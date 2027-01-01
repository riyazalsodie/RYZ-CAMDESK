use std::{
    path::{Path, PathBuf},
    sync::{
        atomic::{AtomicBool, Ordering},
        Arc,
    },
    thread::JoinHandle,
    time::Duration,
};

use crate::{
    models::VirtualCameraStatus,
    state::{lock, Shared},
};

pub const VCAM_NAME: &str = "CamDesk Virtual Camera";
pub const VCAM_CLSID: &str = "{7B4E9A21-3C6D-4F08-9D2A-516E8C44B37F}";
const VCAM_DLL: &[u8] = include_bytes!("../resources/CamDeskVirtualCamera.dll");
const VCAM_NOTE: &str = "One-time DirectShow setup. Windows asks for administrator approval (UAC). Works with 64-bit desktop apps like OBS, Zoom, Teams, Meet and Discord.";

pub struct VcamHandle {
    stop: Arc<AtomicBool>,
    thread: Option<JoinHandle<()>>,
}

impl VcamHandle {
    pub fn stop(mut self) {
        self.stop.store(true, Ordering::SeqCst);
        if let Some(thread) = self.thread.take() {
            let _ = thread.join();
        }
    }
}

impl Drop for VcamHandle {
    fn drop(&mut self) {
        self.stop.store(true, Ordering::SeqCst);
    }
}

pub fn status(active: bool) -> VirtualCameraStatus {
    #[cfg(windows)]
    {
        let path = registered_dll_path();
        VirtualCameraStatus {
            supported: true,
            installed: path.is_some(),
            active,
            name: VCAM_NAME.to_string(),
            dll_path: path,
            note: VCAM_NOTE.to_string(),
        }
    }
    #[cfg(not(windows))]
    {
        let _ = active;
        VirtualCameraStatus {
            supported: false,
            installed: false,
            active: false,
            name: VCAM_NAME.to_string(),
            dll_path: None,
            note: "The virtual camera output is currently available on Windows only.".to_string(),
        }
    }
}

pub fn dll_install_path(config_dir: &Path) -> PathBuf {
    config_dir.join("driver").join("CamDeskVirtualCamera.dll")
}

fn write_dll(config_dir: &Path) -> Result<PathBuf, String> {
    let path = dll_install_path(config_dir);
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(|e| format!("Couldn't create driver folder: {e}"))?;
    }
    std::fs::write(&path, VCAM_DLL).map_err(|e| format!("Couldn't write the virtual camera driver: {e}"))?;
    Ok(path)
}

pub async fn install(config_dir: &Path) -> Result<VirtualCameraStatus, String> {
    #[cfg(windows)]
    {
        let path = write_dll(config_dir)?;
        let path_string = path.to_string_lossy().to_string();
        let escaped = path_string.replace('\'', "''");
        let script = format!(
            "$p = Start-Process -FilePath regsvr32.exe -ArgumentList '/s', '\"{}\"' -Verb RunAs -Wait -PassThru; exit $p.ExitCode",
            escaped
        );

        let output = tokio::process::Command::new("powershell")
            .args([
                "-NoProfile",
                "-ExecutionPolicy",
                "Bypass",
                "-Command",
                &script,
            ])
            .creation_flags(0x0800_0000) // CREATE_NO_WINDOW
            .output()
            .await
            .map_err(|e| format!("Couldn't launch the Windows installer helper: {e}"))?;

        if !output.status.success() {
            let stderr = String::from_utf8_lossy(&output.stderr);
            let detail = stderr.trim();
            return Err(if detail.is_empty() {
                "Driver registration was cancelled or blocked. Approve the Windows UAC prompt and try again."
                    .to_string()
            } else {
                format!("Driver registration failed: {detail}")
            });
        }

        if registered_dll_path().is_none() {
            return Err(
                "Windows didn't finish registering the virtual camera. Check your security software and try again."
                    .to_string(),
            );
        }

        let _ = config_dir;
        Ok(status(false))
    }
    #[cfg(not(windows))]
    {
        let _ = config_dir;
        Err("The virtual camera driver is only available on Windows.".to_string())
    }
}

pub async fn uninstall(config_dir: &Path) -> Result<VirtualCameraStatus, String> {
    #[cfg(windows)]
    {
        let Some(existing) = registered_dll_path() else {
            return Ok(status(false));
        };
        let _ = write_dll(config_dir);
        let escaped = existing.replace('\'', "''");
        let script = format!(
            "$p = Start-Process -FilePath regsvr32.exe -ArgumentList '/s', '/u', '\"{}\"' -Verb RunAs -Wait -PassThru; exit $p.ExitCode",
            escaped
        );

        let output = tokio::process::Command::new("powershell")
            .args([
                "-NoProfile",
                "-ExecutionPolicy",
                "Bypass",
                "-Command",
                &script,
            ])
            .creation_flags(0x0800_0000)
            .output()
            .await
            .map_err(|e| format!("Couldn't launch the Windows uninstall helper: {e}"))?;

        if !output.status.success() {
            return Err(
                "Uninstalling was cancelled or blocked. Approve the Windows UAC prompt and try again."
                    .to_string(),
            );
        }
        if registered_dll_path().is_some() {
            return Err("The virtual camera is still registered. Close apps using it and try again.".to_string());
        }
        let install_path = dll_install_path(config_dir);
        let _ = std::fs::remove_file(install_path);
        Ok(status(false))
    }
    #[cfg(not(windows))]
    {
        let _ = config_dir;
        Ok(status(false))
    }
}

/// Start the background thread that decodes incoming JPEG frames and writes RGBA pixels
/// into the DirectShow filter's shared memory buffer.
pub fn start_writer(shared: Arc<Shared>) -> VcamHandle {
    let stop = Arc::new(AtomicBool::new(false));
    let thread_stop = stop.clone();
    let result = std::thread::Builder::new()
        .name("camdesk-vcam-writer".into())
        .spawn(move || writer_loop(shared, thread_stop));
    let thread = result.ok();

    #[cfg(not(windows))]
    {
        let _ = thread;
    }

    VcamHandle { stop, thread }
}

fn writer_loop(shared: Arc<Shared>, stop: Arc<AtomicBool>) {
    #[cfg(windows)]
    {
        // Keep the named events alive for the whole writer lifetime. The DirectShow filter opens
        // them before it creates the shared mapping, so they must never disappear between retries.
        let Some(events) = VcamEvents::create() else {
            eprintln!("[camdesk] virtual camera: could not create shared-memory events");
            return;
        };
        let mut mapping: Option<VcamMapping> = None;
        let mut last_seq = 0u64;
        while !stop.load(Ordering::Relaxed) {
            if mapping.is_none() {
                mapping = VcamMapping::open(&events);
                if mapping.is_none() {
                    std::thread::sleep(Duration::from_millis(30));
                    continue;
                }
            }

            let frame = { lock(&shared.latest_frame).clone() };
            if let Some((seq, bytes)) = frame {
                if seq != last_seq {
                    last_seq = seq;
                    if let Some(map) = mapping.as_mut() {
                        if let Err(err) = map.send_jpeg(&bytes) {
                            eprintln!("[camdesk] virtual camera write failed: {err}");
                            mapping = None;
                        }
                    }
                } else {
                    std::thread::sleep(Duration::from_millis(6));
                }
            } else {
                std::thread::sleep(Duration::from_millis(30));
            }
        }
        // VcamMapping closes its handles on drop.
        drop(mapping);
    }
    #[cfg(not(windows))]
    {
        let _ = (shared, stop);
    }
}

// ---------------------------------------------------------------------------
// Windows: DirectShow filter registration + shared-memory protocol
// ---------------------------------------------------------------------------

#[cfg(windows)]
fn wide(value: &str) -> Vec<u16> {
    value.encode_utf16().chain(std::iter::once(0)).collect()
}

#[cfg(windows)]
pub fn registered_dll_path() -> Option<String> {
    use std::ptr;
    use windows_sys::Win32::Foundation::ERROR_SUCCESS;
    use windows_sys::Win32::System::Registry::{
        RegCloseKey, RegOpenKeyExW, RegQueryValueExW, HKEY, HKEY_CLASSES_ROOT, KEY_READ,
        KEY_WOW64_64KEY,
    };

    let subkey = wide(&format!("CLSID\\{}\\InprocServer32", VCAM_CLSID));
    let mut hkey: HKEY = ptr::null_mut();
    let result = unsafe {
        RegOpenKeyExW(
            HKEY_CLASSES_ROOT,
            subkey.as_ptr(),
            0,
            KEY_READ | KEY_WOW64_64KEY,
            &mut hkey,
        )
    };
    if result != ERROR_SUCCESS {
        return None;
    }

    let mut value_type: u32 = 0;
    let mut size: u32 = 0;
    let result = unsafe {
        RegQueryValueExW(
            hkey,
            ptr::null(),
            ptr::null(),
            &mut value_type,
            ptr::null_mut(),
            &mut size,
        )
    };
    if result != ERROR_SUCCESS || size == 0 {
        unsafe { RegCloseKey(hkey) };
        return None;
    }

    let mut buffer = vec![0u8; size as usize + 2];
    let result = unsafe {
        RegQueryValueExW(
            hkey,
            ptr::null(),
            ptr::null(),
            &mut value_type,
            buffer.as_mut_ptr(),
            &mut size,
        )
    };
    unsafe { RegCloseKey(hkey) };
    if result != ERROR_SUCCESS {
        return None;
    }

    let units = unsafe { std::slice::from_raw_parts(buffer.as_ptr() as *const u16, (size as usize) / 2) };
    let end = units.iter().position(|&c| c == 0).unwrap_or(units.len());
    let path = String::from_utf16_lossy(&units[..end]);
    if path.trim().is_empty() {
        None
    } else {
        Some(path)
    }
}

#[cfg(windows)]
struct VcamEvents {
    want: windows_sys::Win32::Foundation::HANDLE,
    sent: windows_sys::Win32::Foundation::HANDLE,
}

#[cfg(windows)]
impl VcamEvents {
    fn create() -> Option<Self> {
        use std::ptr;
        use windows_sys::Win32::Foundation::CloseHandle;
        use windows_sys::Win32::System::Threading::CreateEventA;
        unsafe {
            // The filter's shared.inl derives names by writing the capability index into the last
            // character; index 0 becomes NUL, so device #1 is "CamDesk_Want" / "CamDesk_Sent".
            let want = CreateEventA(ptr::null(), 0, 0, b"CamDesk_Want\0".as_ptr());
            let sent = CreateEventA(ptr::null(), 0, 0, b"CamDesk_Sent\0".as_ptr());
            if want.is_null() || sent.is_null() {
                CloseHandle(want);
                CloseHandle(sent);
                return None;
            }
            Some(Self { want, sent })
        }
    }
}

#[cfg(windows)]
impl Drop for VcamEvents {
    fn drop(&mut self) {
        use windows_sys::Win32::Foundation::CloseHandle;
        unsafe {
            CloseHandle(self.want);
            CloseHandle(self.sent);
        }
    }
}

#[cfg(windows)]
struct VcamMapping {
    sent_event: windows_sys::Win32::Foundation::HANDLE,
    mutex: windows_sys::Win32::Foundation::HANDLE,
    mapping: windows_sys::Win32::Foundation::HANDLE,
    view: *mut u8,
}

#[cfg(windows)]
unsafe impl Send for VcamMapping {}

#[cfg(windows)]
impl VcamMapping {
    fn open(events: &VcamEvents) -> Option<Self> {
        use std::ptr;
        use windows_sys::Win32::Foundation::{CloseHandle, INVALID_HANDLE_VALUE};
        use windows_sys::Win32::System::Memory::{
            MapViewOfFile, OpenFileMappingA, UnmapViewOfFile, FILE_MAP_WRITE,
        };
        use windows_sys::Win32::System::Threading::OpenMutexW;

        const SYNCHRONIZE: u32 = 0x0010_0000;

        unsafe {
            // The camera filter creates the mutex and the data mapping when an app opens the camera.
            let mutex = OpenMutexW(SYNCHRONIZE, 0, wide("CamDesk_Mutx").as_ptr());
            if mutex.is_null() {
                return None;
            }
            let mapping = OpenFileMappingA(FILE_MAP_WRITE, 0, b"CamDesk_Data\0".as_ptr());
            if mapping.is_null() {
                CloseHandle(mutex);
                return None;
            }

            let address = MapViewOfFile(mapping, FILE_MAP_WRITE, 0, 0, 0);
            let base = address.Value as *mut u8;
            if base.is_null() || base == INVALID_HANDLE_VALUE as *mut u8 {
                CloseHandle(mapping);
                CloseHandle(mutex);
                return None;
            }

            // Wait briefly for the filter to publish its buffer capacity (first field).
            let mut max_size = 0u32;
            for _ in 0..20 {
                max_size = ptr::read_volatile(base as *const u32);
                if max_size > 0 {
                    break;
                }
                std::thread::sleep(Duration::from_millis(10));
            }
            if max_size == 0 {
                UnmapViewOfFile(address);
                CloseHandle(mapping);
                CloseHandle(mutex);
                return None;
            }

            Some(Self {
                sent_event: events.sent,
                mutex,
                mapping,
                view: base,
            })
        }
    }

    fn send_jpeg(&mut self, jpeg: &[u8]) -> Result<(), String> {
        use std::ptr;
        use windows_sys::Win32::System::Threading::{
            ReleaseMutex, SetEvent, WaitForSingleObject, INFINITE,
        };
        use windows_sys::Win32::Foundation::WAIT_OBJECT_0;

        const HEADER_SIZE: usize = 32;

        let decoded = image::load_from_memory_with_format(jpeg, image::ImageFormat::Jpeg)
            .map_err(|e| format!("jpeg decode: {e}"))?;
        let rgba = decoded.to_rgba8();
        let (width, height) = rgba.dimensions();
        let data = rgba.as_raw();
        if width == 0 || height == 0 {
            return Ok(());
        }

        unsafe {
            // Header layout (C++ SharedMemHeader):
            // maxSize, width, height, stride (pixels), format, resizemode, mirrormode, timeout, data...
            let max_size = ptr::read_volatile(self.view as *const u32) as usize;
            if max_size < data.len() {
                return Err(format!(
                    "frame of {} bytes does not fit shared buffer of {} bytes",
                    data.len(),
                    max_size
                ));
            }

            let wait = WaitForSingleObject(self.mutex, INFINITE);
            if wait != WAIT_OBJECT_0 {
                return Err("could not lock shared frame mutex".into());
            }

            let header = self.view as *mut i32;
            ptr::write_volatile(header.add(1), width as i32); // width
            ptr::write_volatile(header.add(2), height as i32); // height
            ptr::write_volatile(header.add(3), width as i32); // stride in pixels
            ptr::write_volatile(header.add(4), 0); // FORMAT_UINT8 (RGBA)
            ptr::write_volatile(header.add(5), 1); // RESIZEMODE_LINEAR
            ptr::write_volatile(header.add(6), 0); // MIRRORMODE_DISABLED
            ptr::write_volatile(header.add(7), 400); // timeout hint in ms

            ptr::copy_nonoverlapping(data.as_ptr(), self.view.add(HEADER_SIZE), data.len());

            ReleaseMutex(self.mutex);
            SetEvent(self.sent_event);
        }
        Ok(())
    }
}

#[cfg(windows)]
impl Drop for VcamMapping {
    fn drop(&mut self) {
        use windows_sys::Win32::Foundation::CloseHandle;
        use windows_sys::Win32::System::Memory::{UnmapViewOfFile, MEMORY_MAPPED_VIEW_ADDRESS};
        unsafe {
            UnmapViewOfFile(MEMORY_MAPPED_VIEW_ADDRESS {
                Value: self.view as *mut core::ffi::c_void,
            });
            CloseHandle(self.mapping);
            CloseHandle(self.mutex);
        }
    }
}
