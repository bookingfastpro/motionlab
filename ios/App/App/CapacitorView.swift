import SwiftUI
import Capacitor

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        MotionLabViewController() // enregistre le module natif d'import (MediaImportPlugin.swift)
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}
