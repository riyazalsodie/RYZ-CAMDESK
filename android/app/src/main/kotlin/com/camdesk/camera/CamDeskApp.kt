package com.camdesk.camera

import android.app.Application
import com.camdesk.camera.camera.StreamController
import com.camdesk.camera.data.PairingStore

class CamDeskApp : Application() {
    lateinit var pairingStore: PairingStore
        private set

    lateinit var streamController: StreamController
        private set

    override fun onCreate() {
        super.onCreate()
        pairingStore = PairingStore(this)
        streamController = StreamController(this, pairingStore)
    }
}

