import SwiftUI
import ARKit
import SceneKit
import Combine

// Indoor positioning prototype: ARKit world tracking (LiDAR-assisted where available) mapped onto the
// IfcSpace footprints of a chosen IFC model with a two-point calibration. Camera frames and positions
// are processed on the device only; nothing is uploaded.

/// Runs ARKit and publishes the device position (metres, AR world) and heading.
@MainActor final class ARPositionTracker: NSObject, ObservableObject, ARSessionDelegate {
    let session = ARSession()
    @Published var position: SIMD3<Float>?
    @Published var heading: Float = 0
    @Published var trackingNote = "Kamera wird gestartet …"
    @Published var lidar = ARWorldTrackingConfiguration.supportsSceneReconstruction(.mesh)
    private var lastPublish = Date.distantPast

    func start() {
        guard ARWorldTrackingConfiguration.isSupported else { trackingNote = "Dieses Gerät unterstützt keine AR-Ortung."; return }
        let configuration = ARWorldTrackingConfiguration()
        configuration.worldAlignment = .gravity
        if lidar { configuration.sceneReconstruction = .mesh }
        session.delegate = self
        session.run(configuration, options: [.resetTracking, .removeExistingAnchors])
    }
    func stop() { session.pause(); position = nil }

    nonisolated func session(_ session: ARSession, didUpdate frame: ARFrame) {
        let transform = frame.camera.transform
        let state = frame.camera.trackingState
        let p = SIMD3<Float>(transform.columns.3.x, transform.columns.3.y, transform.columns.3.z)
        // Camera looks along -Z; project onto the floor plane for the heading.
        let forward = SIMD2<Float>(-transform.columns.2.x, -transform.columns.2.z)
        Task { @MainActor in
            guard Date().timeIntervalSince(self.lastPublish) > 0.08 else { return }
            self.lastPublish = Date()
            self.position = p
            if simd_length(forward) > 0.1 { self.heading = atan2(forward.y, forward.x) }
            switch state {
            case .normal: self.trackingNote = self.lidar ? "LiDAR-Ortung aktiv" : "Kamera-Ortung aktiv"
            case .notAvailable: self.trackingNote = "Ortung nicht verfügbar"
            case .limited(let reason):
                switch reason {
                case .excessiveMotion: self.trackingNote = "Langsamer bewegen"
                case .insufficientFeatures: self.trackingNote = "Mehr Umgebung zeigen (Wände, Möbel)"
                case .initializing: self.trackingNote = "Ortung startet – Handy langsam schwenken"
                case .relocalizing: self.trackingNote = "Ortung wird wiederhergestellt"
                @unknown default: self.trackingNote = "Ortung eingeschränkt"
                }
            }
        }
    }
}

/// Rotation + translation from AR floor coordinates (x, z) to model plan coordinates (x, z).
struct PlanCalibration {
    let arA: CGPoint, modelA: CGPoint, arB: CGPoint, modelB: CGPoint
    let arFloorY: Double
    let floorBase: Double
    var angle: Double { atan2(Double(modelB.y - modelA.y), Double(modelB.x - modelA.x)) - atan2(Double(arB.y - arA.y), Double(arB.x - arA.x)) }
    /// Distance ratio between model and real world; ~1 for a correctly scaled model in metres.
    var scaleCheck: Double { Double(hypot(modelB.x - modelA.x, modelB.y - modelA.y) / max(hypot(arB.x - arA.x, arB.y - arA.y), 0.01)) }
    func model(_ ar: CGPoint) -> CGPoint {
        let c = cos(angle), s = sin(angle)
        // Fit through the midpoint of both pairs so a slightly off tap is spread over both ends.
        let arM = CGPoint(x: (arA.x + arB.x) / 2, y: (arA.y + arB.y) / 2), mM = CGPoint(x: (modelA.x + modelB.x) / 2, y: (modelA.y + modelB.y) / 2)
        let dx = Double(ar.x - arM.x), dy = Double(ar.y - arM.y)
        return CGPoint(x: Double(mM.x) + c * dx - s * dy, y: Double(mM.y) + s * dx + c * dy)
    }
    func modelHeading(_ arHeading: Float) -> Double { Double(arHeading) + angle }
    /// Inverse of `model(_:)`: plan point → AR floor coordinates (x, z).
    func ar(_ model: CGPoint) -> CGPoint {
        let c = cos(-angle), s = sin(-angle)
        let arM = CGPoint(x: (arA.x + arB.x) / 2, y: (arA.y + arB.y) / 2), mM = CGPoint(x: (modelA.x + modelB.x) / 2, y: (modelA.y + modelB.y) / 2)
        let dx = Double(model.x - mM.x), dy = Double(model.y - mM.y)
        return CGPoint(x: Double(arM.x) + c * dx - s * dy, y: Double(arM.y) + s * dx + c * dy)
    }
}

struct RoomLocatorView: View {
    let building: Building
    @ObservedObject var account: AccountModel
    @StateObject private var tracker = ARPositionTracker()
    @State private var models: [BuildingDocument] = []
    @State private var selectedModel: Int?
    @State private var modelURL: URL?
    @State private var plan: LocatorModel?
    @State private var planRooms: [LocatorRoom] = []
    @State private var planFloors: [(id: Int, name: String, base: Double)] = []
    @State private var overlay: LocatorOverlay?
    @State private var overlayFailed = false
    @State private var loading = false
    @State private var problem: String?
    @State private var floorID: Int?
    @State private var pointA: (ar: CGPoint, model: CGPoint, y: Double)?
    @State private var calibration: PlanCalibration?
    @State private var lamps: [ConnectedLamp] = []
    @State private var devices: [BuildingDevice] = []
    @State private var running = false
    @State private var snapNote: String?
    @State private var showAR = false
    @State private var reportHere: IssueLocation?
    @State private var reportedNote: String?
    @Environment(\.scenePhase) private var scenePhase

    private var floors: [(id: Int, name: String, base: Double)] { planFloors }
    /// Ohne doppelte Räume, mit den auf dem Server gespeicherten Namen.
    private var rooms: [LocatorRoom] { planRooms }
    private func readings(_ room: LocatorRoom) -> [RoomReading] { overlay?.readings(for: room) ?? [] }
    private var arPoint: CGPoint? { tracker.position.map { CGPoint(x: Double($0.x), y: Double($0.z)) } }
    private var currentFloor: (id: Int, name: String, base: Double)? {
        guard let calibration, let y = tracker.position?.y else { return floors.first { $0.id == floorID } }
        let height = calibration.floorBase + Double(y) - calibration.arFloorY
        return floors.last { $0.base <= height + 0.8 } ?? floors.first
    }
    private var modelPoint: CGPoint? { calibration.flatMap { c in arPoint.map { c.model($0) } } }
    private var currentRoom: LocatorRoom? {
        guard let p = modelPoint, let floor = currentFloor else { return nil }
        return LocatorModel.room(at: p, floor: floor.id, base: floor.base, in: rooms)
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                if running && !showAR { cameraCard }
                if plan == nil { setupCard } else { planCard; if calibration != nil { roomCard } }
                if let problem { Label(problem, systemImage: "exclamationmark.triangle").font(.footnote).foregroundStyle(.orange).padding(14).frame(maxWidth: .infinity, alignment: .leading).d21Card(cornerRadius: 18) }
                Label("Kamera und LiDAR werden nur auf dem iPhone ausgewertet. Es werden keine Bilder oder Positionen gespeichert oder hochgeladen.", systemImage: "lock.shield").font(.caption).foregroundStyle(.secondary)
            }.padding(20)
        }
        .background(Color(uiColor: .systemGroupedBackground))
        .navigationTitle("Wo bin ich?").navigationBarTitleDisplayMode(.inline)
        .overlay { if let modelURL, plan == nil { IFCWebView(modelURL: modelURL, onRooms: receive).frame(width: 2, height: 2).opacity(0.01).allowsHitTesting(false) } }
        .fullScreenCover(isPresented: $showAR) {
            if let calibration {
                RoomARExperience(tracker: tracker, calibration: calibration, rooms: rooms, overlay: overlay, floors: floors, currentFloorID: currentFloor?.id, currentRoom: currentRoom) { showAR = false }
            }
        }
        .sheet(isPresented: Binding(get: { reportHere != nil }, set: { if !$0 { reportHere = nil } })) {
            IssueReportSheet(building: building, account: account, location: reportHere) { issue in reportedNote = "„\(issue.title)“ gemeldet" }
        }
        .task { await loadModels() }
        // Messwerte und Raumnamen laden und regelmäßig auffrischen, solange der Plan offen ist.
        .task(id: plan == nil ? nil : selectedModel) {
            guard plan != nil, let id = selectedModel else { return }
            while !Task.isCancelled {
                await loadReadings(id)
                try? await Task.sleep(for: .seconds(60))
            }
        }
        .onChange(of: scenePhase) { _, phase in
            if phase == .background { tracker.stop(); running = false }
            else if phase == .active, plan != nil, !running {
                // Nach einer Pause beginnt ARKit von vorn. Die alte Ausrichtung würde falsche Räume zeigen.
                if calibration != nil || pointA != nil { problem = tr("Die Ortung wurde unterbrochen. Bitte einmal neu ausrichten.") }
                calibration = nil; pointA = nil; snapNote = nil; showAR = false
                tracker.start(); running = true
            }
        }
        .onDisappear { tracker.stop(); if let modelURL { try? FileManager.default.removeItem(at: modelURL.deletingLastPathComponent()) } }
    }

    // MARK: Setup

    private var setupCard: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack(spacing: 14) {
                Image(systemName: "location.viewfinder").font(.title2.weight(.semibold)).foregroundStyle(.white).frame(width: 52, height: 52).background(d21Accent.gradient, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                VStack(alignment: .leading, spacing: 3) {
                    Text("Raum per LiDAR erkennen").font(.headline)
                    Text(tracker.lidar ? "LiDAR verfügbar" : "Ohne LiDAR – Kamera-Ortung, etwas ungenauer").font(.caption).foregroundStyle(.secondary)
                }
            }
            if models.isEmpty && !loading { Text("Für dieses Gebäude ist noch kein IFC-Modell hinterlegt.").font(.subheadline).foregroundStyle(.secondary) }
            if !models.isEmpty {
                Picker("IFC-Modell", selection: $selectedModel) { ForEach(models) { Text($0.name).tag(Optional($0.id)) } }.pickerStyle(.menu).tint(d21Accent)
                Button { Task { await prepare() } } label: {
                    Label(loading ? "Räume werden gelesen …" : "Modell laden", systemImage: loading ? "hourglass" : "cube.transparent").frame(maxWidth: .infinity)
                }.buttonStyle(.borderedProminent).tint(d21Accent).disabled(loading || selectedModel == nil)
            }
            if loading { ProgressView().frame(maxWidth: .infinity) }
        }.padding(16).d21Card(cornerRadius: 22)
    }

    private func loadModels() async {
        do {
            let docs = try await account.documents(buildingID: building.id)
            models = docs.filter { $0.mime_type == "application/x-step" || $0.name.lowercased().hasSuffix(".ifc") }
            selectedModel = building.model_document_id.flatMap { id in models.contains { $0.id == id } ? id : nil } ?? models.first?.id
            lamps = (try? await account.request("buildings/\(building.id)/lamps")) ?? []
            devices = (try? await account.request("buildings/\(building.id)/devices")) ?? []
        } catch { problem = error.localizedDescription }
    }

    private func prepare() async {
        guard let id = selectedModel, let document = models.first(where: { $0.id == id }) else { return }
        loading = true; problem = nil; plan = nil
        do { modelURL = try await account.previewDocument(document).url }
        catch { loading = false; problem = error.localizedDescription }
    }

    private func receive(_ data: Data) {
        loading = false
        do {
            let value = try JSONDecoder().decode(LocatorModel.self, from: data)
            guard !value.rooms.isEmpty else { problem = "Im Modell wurden keine Räume (IfcSpace) mit Grundriss gefunden. Beim Revit-Export bitte Räume einschließen."; return }
            planRooms = value.mergedRooms; planFloors = value.floors
            plan = value; floorID = value.defaultFloorID
            if let modelURL { try? FileManager.default.removeItem(at: modelURL.deletingLastPathComponent()) }
            modelURL = nil
            tracker.start(); running = true
            #if DEBUG
            if LiveClimatePreview.locatorEnabled {
                tracker.position = LiveClimatePreview.locatorPosition(in: value)
                calibration = LiveClimatePreview.locatorCalibration
            }
            #endif
        } catch { problem = "Die Räume konnten nicht gelesen werden." }
    }

    private func loadReadings(_ documentID: Int) async {
        do {
            let value: LocatorOverlay = try await account.request("documents/\(documentID)/sensor-overlay")
            guard !Task.isCancelled, let plan else { return }
            overlay = value; overlayFailed = false
            planRooms = plan.mergedRooms.map { room in value.name(for: room).map(room.renamed) ?? room }
        } catch { if !Task.isCancelled { overlayFailed = true } }
    }

    // MARK: Camera + plan

    private var cameraCard: some View {
        ZStack(alignment: .bottomLeading) {
            ARCameraPreview(session: tracker.session).frame(height: 150).clipShape(RoundedRectangle(cornerRadius: 20, style: .continuous))
            Label(tracker.trackingNote, systemImage: tracker.lidar ? "sensor.tag.radiowaves.forward" : "camera").font(.caption.weight(.semibold))
                .padding(.horizontal, 10).padding(.vertical, 6).background(.ultraThinMaterial, in: Capsule()).padding(10)
        }
    }

    private var planCard: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack {
                Text(calibration == nil ? "Einmal ausrichten" : (currentFloor?.name ?? "Grundriss")).font(.headline)
                Spacer()
                if calibration == nil {
                    Picker("Geschoss", selection: $floorID) { ForEach(floors, id: \.id) { Text($0.name).tag(Optional($0.id)) } }.pickerStyle(.menu).tint(d21Accent)
                } else {
                    Button("Neu ausrichten", systemImage: "scope") { calibration = nil; pointA = nil; snapNote = nil }.font(.caption.weight(.semibold))
                }
            }
            if calibration == nil {
                Text(pointA == nil
                     ? "1. Stell dich an eine eindeutige Stelle, z. B. in eine Türöffnung, und tippe genau diese Stelle im Grundriss an."
                     : "2. Geh 4–8 Meter geradeaus zu einer zweiten eindeutigen Stelle und tippe sie an.")
                    .font(.subheadline).foregroundStyle(.secondary)
            }
            FloorPlanView(rooms: floorRooms, walls: floorWalls, doors: floorDoors, highlight: currentRoom?.id, you: modelPoint, heading: youHeading, markers: markers, tap: planTap)
                .frame(height: 420)
            Text(calibration == nil ? "Mit zwei Fingern zoomen und verschieben. Ein Tipp nahe einer Tür (orange) rastet in der Türmitte ein." : "Mit zwei Fingern zoomen und verschieben.")
                .font(.caption2).foregroundStyle(.secondary)
            if plan?.truncated == true {
                Label("Das Modell ist sehr groß. Im Plan können Räume oder Wände fehlen.", systemImage: "exclamationmark.triangle").font(.caption).foregroundStyle(.orange)
            }
            if let snapNote { Label(snapNote, systemImage: "scope").font(.caption.weight(.semibold)).foregroundStyle(d21Accent) }
            if let calibration, abs(calibration.scaleCheck - 1) > 0.25 {
                Label("Die gelaufene Strecke passt nicht zum Abstand im Plan (Faktor \(calibration.scaleCheck.formatted(.number.precision(.fractionLength(2))))). Bitte neu ausrichten und die Punkte genauer antippen.", systemImage: "exclamationmark.triangle").font(.caption).foregroundStyle(.orange)
            }
        }.padding(16).d21Card(cornerRadius: 22)
    }

    private var floorRooms: [LocatorRoom] {
        let id: Int? = currentFloor?.id ?? floorID
        return rooms.filter { $0.isOn(floor: id, base: floorBase) }
    }
    private var floorBase: Double { (currentFloor ?? floors.first { $0.id == floorID })?.base ?? 0 }
    private var floorWalls: [LocatorWall] { let y = floorBase + 0.3; return (plan?.walls ?? []).filter { $0.min_y <= y && $0.max_y >= y } }
    private var floorDoors: [LocatorDoor] { let y = floorBase + 0.3; return (plan?.doors ?? []).filter { $0.min_y <= y && $0.max_y >= y } }
    private var youHeading: Double? {
        guard let calibration else { return nil }
        return calibration.modelHeading(tracker.heading)
    }
    private var markers: [CGPoint] {
        guard let a = pointA else { return [] }
        return [a.model]
    }
    private var planTap: ((CGPoint) -> Void)? {
        guard calibration == nil else { return nil }
        return { point in calibrate(point) }
    }

    private func calibrate(_ tapped: CGPoint) {
        var model = tapped
        if let door = floorDoors.min(by: { hypot($0.x - tapped.x, $0.z - tapped.y) < hypot($1.x - tapped.x, $1.z - tapped.y) }), hypot(door.x - tapped.x, door.z - tapped.y) < 1.2 {
            model = door.point; snapNote = "In der Türmitte eingerastet"
        } else { snapNote = nil }
        guard let ar = arPoint, let y = tracker.position?.y, let floor = floors.first(where: { $0.id == floorID }) else { problem = "Die Ortung läuft noch nicht. Handy kurz langsam schwenken."; return }
        problem = nil
        if let a = pointA {
            guard hypot(ar.x - a.ar.x, ar.y - a.ar.y) > 2 else { problem = "Bitte mindestens 2 Meter vom ersten Punkt entfernt antippen."; return }
            calibration = PlanCalibration(arA: a.ar, modelA: a.model, arB: ar, modelB: model, arFloorY: a.y, floorBase: floor.base)
            pointA = nil
        } else { pointA = (ar, model, Double(y)) }
    }

    // MARK: Room data

    /// Raum-IDs gelten nur innerhalb eines Modells. Doppelte Räume zählen als ein Raum.
    private func belongs(to room: LocatorRoom, space: Int?, document: Int?) -> Bool {
        guard let space, document == nil || document == selectedModel else { return false }
        return room.spaceIDs.contains(space)
    }

    private var roomCard: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack(spacing: 12) {
                Image(systemName: currentRoom == nil ? "questionmark.circle" : "door.left.hand.open").font(.title3.weight(.semibold)).foregroundStyle(.white)
                    .frame(width: 44, height: 44).background((currentRoom == nil ? Color.gray : d21Accent).gradient, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                VStack(alignment: .leading, spacing: 2) {
                    Text(currentRoom?.name ?? "Außerhalb eines Raums").font(.headline)
                    Text(currentFloor?.name ?? "").font(.caption).foregroundStyle(.secondary)
                }
            }
            Button { showAR = true } label: {
                Label("AR-Ansicht", systemImage: "arkit").font(.subheadline.weight(.semibold)).frame(maxWidth: .infinity)
            }.buttonStyle(.borderedProminent).tint(.indigo)
            if let point = modelPoint, let document = selectedModel {
                Button {
                    // Model coordinates: plan x/z plus about 1 m above the current floor.
                    reportHere = IssueLocation(documentID: document, spaceID: currentRoom?.id, room: currentRoom?.name ?? "", point: .init(x: Double(point.x), y: floorBase + 1.0, z: Double(point.y)))
                } label: { Label("Mangel hier melden", systemImage: "exclamationmark.bubble").font(.subheadline.weight(.semibold)).frame(maxWidth: .infinity) }
                .buttonStyle(.bordered).tint(.red)
                if let reportedNote { Label(reportedNote, systemImage: "checkmark.circle.fill").font(.caption.weight(.semibold)).foregroundStyle(.green) }
            }
            if let room = currentRoom {
                let roomLamps = lamps.filter { belongs(to: room, space: $0.location?.space_id, document: $0.location?.document_id) }
                let roomDevices = devices.filter { belongs(to: room, space: $0.space_id, document: $0.document_id) }
                if roomLamps.isEmpty && roomDevices.isEmpty {
                    Text("Diesem Raum sind noch keine Geräte zugeordnet. Unter Geräte → „Gebäude & Raum“ kannst du Lampen diesem IFC-Raum zuordnen.").font(.footnote).foregroundStyle(.secondary)
                }
                ForEach(roomLamps) { lamp in ConnectedLampCard(lamp: lamp, account: account, assign: {}, changed: { lamps = (try? await account.request("buildings/\(building.id)/lamps")) ?? lamps }) }
                ForEach(roomDevices) { device in Label(device.name + " · " + device.kind.title, systemImage: device.kind.symbol).font(.subheadline) }
                RoomReadingTiles(readings: readings(room), loading: overlay == nil && !overlayFailed, failed: overlayFailed)
            }
        }.padding(16).d21Card(cornerRadius: 22)
    }
}

/// Letzte Messwerte des Raums mit Messzeit. Fehlende Werte werden nicht ersetzt.
private struct RoomReadingTiles: View {
    let readings: [RoomReading]
    let loading: Bool
    let failed: Bool
    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            if failed {
                Label(readings.isEmpty ? "Die Messwerte konnten nicht geladen werden." : "Keine Verbindung. Angezeigt werden die zuletzt geladenen Werte.", systemImage: "wifi.exclamationmark").font(.caption).foregroundStyle(.orange)
            }
            if loading { ProgressView("Messwerte werden geladen …").font(.footnote) }
            else if readings.isEmpty {
                if !failed { Label("Für diesen Raum liegt noch kein Messwert vor.", systemImage: "sensor").font(.footnote).foregroundStyle(.secondary) }
            } else {
                TimelineView(.periodic(from: .now, by: 30)) { context in
                    LazyVGrid(columns: [GridItem(.adaptive(minimum: 100), spacing: 10, alignment: .top)], alignment: .leading, spacing: 10) {
                        ForEach(readings) { tile($0, now: context.date) }
                    }
                }
            }
        }
    }
    private func tile(_ reading: RoomReading, now: Date) -> some View {
        let stale = reading.isStale(at: now)
        return VStack(alignment: .leading, spacing: 4) {
            Image(systemName: reading.metric.symbol).foregroundStyle(stale ? Color.secondary : d21Accent)
            Text(climateText(reading.value, reading.metric)).font(.subheadline.weight(.bold)).monospacedDigit().foregroundStyle(stale ? .secondary : .primary)
            Text(LocalizedStringKey(reading.metric.title)).font(.caption2).foregroundStyle(.secondary)
            if let date = reading.date { Text(date.formatted(.relative(presentation: .named))).font(.caption2).foregroundStyle(.secondary) }
            if stale { Label("Veraltet", systemImage: "clock.badge.exclamationmark").font(.caption2.weight(.semibold)).foregroundStyle(.orange) }
        }
        .frame(maxWidth: .infinity, alignment: .leading).padding(10)
        .background(Color(uiColor: .tertiarySystemFill), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
        .accessibilityElement(children: .combine)
    }
}

/// Top-down floor plan of one storey (model x/z) with walls, doors, live position and calibration taps.
/// Pinch to zoom and drag to pan; taps are mapped back through the current zoom.
struct FloorPlanView: View {
    let rooms: [LocatorRoom]
    let walls: [LocatorWall]
    let doors: [LocatorDoor]
    let highlight: Int?
    let you: CGPoint?
    let heading: Double?
    let markers: [CGPoint]
    let tap: ((CGPoint) -> Void)?
    @State private var zoom: CGFloat = 1
    @State private var pan: CGSize = .zero
    @GestureState private var pinch: CGFloat = 1
    @GestureState private var drag: CGSize = .zero

    private var bounds: CGRect {
        var minX = Double.infinity, minY = Double.infinity, maxX = -Double.infinity, maxY = -Double.infinity
        func add(_ t: [Double]) { var i = 0; while i + 1 < t.count { minX = min(minX, t[i]); maxX = max(maxX, t[i]); minY = min(minY, t[i + 1]); maxY = max(maxY, t[i + 1]); i += 2 } }
        rooms.forEach { add($0.tris) }; walls.forEach { add($0.tris) }
        guard minX.isFinite else { return CGRect(x: 0, y: 0, width: 10, height: 10) }
        return CGRect(x: minX - 1, y: minY - 1, width: maxX - minX + 2, height: maxY - minY + 2)
    }

    private func path(_ t: [Double], _ map: (CGPoint) -> CGPoint) -> Path {
        var path = Path(); var i = 0
        while i + 5 < t.count {
            path.move(to: map(CGPoint(x: t[i], y: t[i + 1])))
            // Boden und Decke laufen gegenläufig und würden sich beim Füllen aufheben. Deshalb alle gleich herum.
            let b = CGPoint(x: t[i + 2], y: t[i + 3]), c = CGPoint(x: t[i + 4], y: t[i + 5])
            let reversed = (b.x - t[i]) * (c.y - t[i + 1]) - (c.x - t[i]) * (b.y - t[i + 1]) < 0
            path.addLine(to: map(reversed ? c : b))
            path.addLine(to: map(reversed ? b : c))
            path.closeSubpath(); i += 6
        }
        return path
    }

    var body: some View {
        GeometryReader { geo in
            let b = bounds, fit = min(geo.size.width / b.width, geo.size.height / b.height)
            let z = max(1, min(zoom * pinch, 12)), scale = fit * z
            let ox = (geo.size.width - b.width * fit) / 2 * z + pan.width + drag.width - (z - 1) * geo.size.width / 2
            let oy = (geo.size.height - b.height * fit) / 2 * z + pan.height + drag.height - (z - 1) * geo.size.height / 2
            let toView = { (p: CGPoint) in CGPoint(x: ox + (p.x - b.minX) * scale, y: oy + (p.y - b.minY) * scale) }
            let toModel = { (v: CGPoint) in CGPoint(x: (v.x - ox) / scale + b.minX, y: (v.y - oy) / scale + b.minY) }
            ZStack {
                Canvas { context, _ in
                    for room in rooms {
                        let p = path(room.tris, toView), active = room.id == highlight
                        context.fill(p, with: .color(active ? d21Accent.opacity(0.42) : d21Accent.opacity(0.13)))
                    }
                    for wall in walls { context.fill(path(wall.tris, toView), with: .color(Color.primary.opacity(0.78))) }
                    let doorSize = max(5, min(12, scale * 0.45))
                    for door in doors {
                        let p = toView(door.point)
                        context.fill(Path(ellipseIn: CGRect(x: p.x - doorSize / 2, y: p.y - doorSize / 2, width: doorSize, height: doorSize)), with: .color(.orange.opacity(0.9)))
                    }
                    if scale > 7 {
                        for room in rooms { context.draw(Text(room.shortName).font(.system(size: min(13, max(8, scale * 0.35)), weight: room.id == highlight ? .bold : .regular)).foregroundStyle(.secondary), at: toView(room.center)) }
                    }
                    for marker in markers {
                        let p = toView(marker)
                        context.fill(Path(ellipseIn: CGRect(x: p.x - 9, y: p.y - 9, width: 18, height: 18)), with: .color(d21Accent))
                        context.draw(Text("A").font(.caption.bold()).foregroundStyle(.white), at: p)
                    }
                }
                if let you {
                    let p = toView(you)
                    ZStack {
                        Circle().fill(Color.blue.opacity(0.18)).frame(width: 36, height: 36)
                        if let heading { Image(systemName: "location.north.fill").font(.system(size: 17, weight: .bold)).foregroundStyle(.blue).rotationEffect(.radians(heading + .pi / 2)) }
                        else { Circle().fill(.blue).frame(width: 12, height: 12) }
                    }.position(p).animation(.easeOut(duration: 0.15), value: p)
                }
            }
            .contentShape(Rectangle())
            .gesture(SpatialTapGesture().onEnded { value in tap?(toModel(value.location)) }, including: tap == nil ? .none : .all)
            .simultaneousGesture(MagnifyGesture().updating($pinch) { value, state, _ in state = value.magnification }.onEnded { value in zoom = max(1, min(zoom * value.magnification, 12)); if zoom == 1 { pan = .zero } })
            .simultaneousGesture(DragGesture(minimumDistance: 12).updating($drag) { value, state, _ in if z > 1 { state = value.translation } }.onEnded { value in if z > 1 { pan.width += value.translation.width; pan.height += value.translation.height } })
            .overlay(alignment: .topTrailing) {
                if z > 1.01 {
                    Button { withAnimation(.easeOut(duration: 0.2)) { zoom = 1; pan = .zero } } label: { Image(systemName: "arrow.down.right.and.arrow.up.left").font(.caption.weight(.bold)).padding(8).background(.regularMaterial, in: Circle()) }
                        .buttonStyle(.plain).padding(8).accessibilityLabel("Zoom zurücksetzen")
                }
            }
            .accessibilityLabel(highlight.flatMap { id in rooms.first { $0.id == id }?.name }.map { "Grundriss, du bist in \($0)" } ?? "Grundriss")
        }
        .background(Color(uiColor: .tertiarySystemGroupedBackground), in: RoundedRectangle(cornerRadius: 16, style: .continuous))
        .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
    }
}

private struct ARCameraPreview: UIViewRepresentable {
    let session: ARSession
    func makeUIView(context: Context) -> ARSCNView {
        let view = ARSCNView(frame: .zero)
        view.session = session
        view.automaticallyUpdatesLighting = false
        view.scene = SCNScene()
        return view
    }
    func updateUIView(_ uiView: ARSCNView, context: Context) {}
}
