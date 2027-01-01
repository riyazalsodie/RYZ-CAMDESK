## Summary

<!-- Briefly describe what this pull request changes and why. -->

## Type of change

- [ ] Bug fix
- [ ] Feature / enhancement
- [ ] UI / UX polish
- [ ] Performance / latency improvement
- [ ] Documentation / CI

## Checklist

- [ ] No cloud services, telemetry, analytics, or secrets added
- [ ] Settings remain backward-compatible (`#[serde(default)]` where needed)
- [ ] Desktop checks pass (`npx tsc --noEmit`, `npm run build`, `cargo check` in `src-tauri/`)
- [ ] Android checks pass (`.\gradlew.bat testDebugUnitTest` in `android/`), if Android code changed
- [ ] Tested on (list Windows version, phone model, transport Wi-Fi/USB):

