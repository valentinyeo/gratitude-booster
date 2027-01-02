// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "OwnSpeech",
    platforms: [.iOS(.v16)],
    products: [.library(name: "OwnSpeech", targets: ["OwnSpeechPlugin"])],
    dependencies: [.package(name: "capacitor-ios", path: "../ios/App/CapApp-SPM/symlinks/capacitor-ios")],
    targets: [
        .target(name: "OwnSpeechPlugin", dependencies: [
            .product(name: "Capacitor", package: "capacitor-ios")
        ], path: "ios/Sources/OwnSpeechPlugin")
    ]
)
