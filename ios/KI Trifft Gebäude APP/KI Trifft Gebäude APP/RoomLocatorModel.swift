import Foundation
import CoreGraphics

// Räume, Geschosse und Messwerte für „Wo bin ich?“. Ohne ARKit und SwiftUI, damit die Logik auf dem Mac
// testbar ist (ios/tests/RoomLocatorChecks.swift).

struct LocatorRoom: Decodable, Identifiable {
    let id: Int
    /// Raumnummer (IfcSpace.Name); fehlt bei Daten älterer Viewer.
    var number: String?
    var name: String
    let storey: String
    let storey_id: Int
    let min_y: Double
    let max_y: Double
    let tris: [Double]
    /// Gesetzt, wenn das IFC diesen Raum doppelt enthält: ID des ersten, deckungsgleichen Raums.
    var twin_of: Int?
    /// IDs der deckungsgleichen Räume (siehe `LocatorModel.mergedRooms`).
    var twins: [Int] = []

    private enum CodingKeys: String, CodingKey { case id, number, name, storey, storey_id, min_y, max_y, tris, twin_of }

    /// Alle IfcSpace-IDs dieses Raums. Geräte und Sensoren können an jeder davon hängen.
    var spaceIDs: [Int] { [id] + twins }

    func contains(_ p: CGPoint) -> Bool {
        var i = 0
        while i + 5 < tris.count {
            if Self.inside(p, CGPoint(x: tris[i], y: tris[i + 1]), CGPoint(x: tris[i + 2], y: tris[i + 3]), CGPoint(x: tris[i + 4], y: tris[i + 5])) { return true }
            i += 6
        }
        return false
    }
    /// Größenmaß zum Vergleichen: Boden und Decke zählen beide mit.
    var planSize: Double {
        var sum = 0.0, i = 0
        while i + 5 < tris.count {
            sum += abs((tris[i + 2] - tris[i]) * (tris[i + 5] - tris[i + 1]) - (tris[i + 4] - tris[i]) * (tris[i + 3] - tris[i + 1]))
            i += 6
        }
        return sum
    }
    /// Gehört zum Geschoss oder reicht wie ein Treppenhaus oder Luftraum von unten hindurch.
    func isOn(floor id: Int?, base: Double) -> Bool {
        storey_id == id || (min_y < base - 1.5 && max_y > base + 1.5)
    }
    /// Gespeicherten Raumnamen übernehmen. Die Raumnummer bleibt zum Vergleich mit dem Türschild sichtbar.
    func renamed(_ custom: String) -> LocatorRoom {
        var room = self
        let number = number ?? ""
        let rest = custom.hasPrefix(number) ? custom.dropFirst(number.count).first : nil
        let hasNumber = number.isEmpty || custom == number || (rest.map { !$0.isLetter && !$0.isNumber && $0 != "." } ?? false)
        room.name = hasNumber ? custom : number + " · " + custom
        return room
    }
    var center: CGPoint {
        var x = 0.0, y = 0.0, n = 0.0, i = 0
        while i + 1 < tris.count { x += tris[i]; y += tris[i + 1]; n += 1; i += 2 }
        return n > 0 ? CGPoint(x: x / n, y: y / n) : .zero
    }
    var shortName: String { name.count > 22 ? String(name.prefix(21)) + "…" : name }
    private static func inside(_ p: CGPoint, _ a: CGPoint, _ b: CGPoint, _ c: CGPoint) -> Bool {
        func s(_ p1: CGPoint, _ p2: CGPoint, _ p3: CGPoint) -> CGFloat { (p1.x - p3.x) * (p2.y - p3.y) - (p2.x - p3.x) * (p1.y - p3.y) }
        let d1 = s(p, a, b), d2 = s(p, b, c), d3 = s(p, c, a)
        let neg = d1 < 0 || d2 < 0 || d3 < 0, pos = d1 > 0 || d2 > 0 || d3 > 0
        return !(neg && pos)
    }
}

struct LocatorWall: Decodable { let min_y: Double; let max_y: Double; let tris: [Double] }
struct LocatorDoor: Decodable { let x: Double; let z: Double; let w: Double; let min_y: Double; let max_y: Double
    var point: CGPoint { CGPoint(x: x, y: z) }
}

struct LocatorModel: Decodable {
    struct Storey: Decodable { let id: Int; let name: String; var elevation: Double? }
    let rooms: [LocatorRoom]
    let walls: [LocatorWall]
    let doors: [LocatorDoor]
    let storeys: [Storey]
    let truncated: Bool
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        rooms = try c.decode([LocatorRoom].self, forKey: .rooms)
        walls = try c.decodeIfPresent([LocatorWall].self, forKey: .walls) ?? []
        doors = try c.decodeIfPresent([LocatorDoor].self, forKey: .doors) ?? []
        storeys = try c.decode([Storey].self, forKey: .storeys)
        truncated = try c.decode(Bool.self, forKey: .truncated)
    }
    private enum CodingKeys: String, CodingKey { case rooms, walls, doors, storeys, truncated }

    /// Geschosse mit Räumen, nach Höhe sortiert. Der Median verhindert, dass ein tiefer Schacht die Bodenhöhe verschiebt.
    var floors: [(id: Int, name: String, base: Double)] {
        Dictionary(grouping: rooms, by: \.storey_id)
            .map { group in
                let heights = group.value.map(\.min_y).sorted(), name = group.value.first?.storey ?? ""
                return (id: group.key, name: name.isEmpty ? String(localized: "Ohne Geschoss") : name, base: heights[(heights.count - 1) / 2])
            }
            .sorted { $0.base < $1.base }
    }

    /// Vorauswahl: das Geschoss, dessen IFC-Höhe am nächsten bei 0 liegt. Die Raumkoordinaten taugen dafür nicht,
    /// weil ihr Nullpunkt vom Modell abhängt.
    var defaultFloorID: Int? {
        let floors = floors, ids = Set(floors.map(\.id))
        return storeys.filter { ids.contains($0.id) && $0.elevation != nil }.min { abs($0.elevation!) < abs($1.elevation!) }?.id ?? floors.first?.id
    }

    /// Jeder Raum nur einmal. Die IDs der doppelten Räume bleiben in `twins` erhalten.
    var mergedRooms: [LocatorRoom] {
        let ids = Set(rooms.map(\.id))
        let twins = Dictionary(grouping: rooms.filter { $0.twin_of.map(ids.contains) ?? false }, by: { $0.twin_of! })
        return rooms.filter { !($0.twin_of.map(ids.contains) ?? false) }.map { room in
            var room = room
            room.twins = twins[room.id]?.map(\.id) ?? []
            return room
        }
    }

    /// Raum an einem Punkt. Überlappen sich Räume (z. B. Bereich und Büro), gilt der kleinste;
    /// Räume des Geschosses haben Vorrang vor durchgehenden.
    static func room(at point: CGPoint, floor: Int, base: Double, in rooms: [LocatorRoom]) -> LocatorRoom? {
        let hits = rooms.filter { $0.isOn(floor: floor, base: base) && $0.contains(point) }
        let own = hits.filter { $0.storey_id == floor }
        return (own.isEmpty ? hits : own).min { $0.planSize < $1.planSize }
    }
}

/// Antwort von GET documents/:id/sensor-overlay, soweit „Wo bin ich?“ sie braucht.
struct LocatorOverlay: Decodable {
    struct Value: Decodable {
        let metric: String; let value: Double; let measured_at: String?
        let source: String?; let provider: String?; let sensor_id: String?
    }
    struct Room: Decodable { let space_id: Int; let source: String?; let values: [Value] }
    struct Name: Decodable { let space_id: Int; let room: String }
    let rooms: [Room]
    let room_names: [Name]?

    /// Neuester echter Wert je Messgröße. Test- und Demowerte werden nie angezeigt.
    func readings(for room: LocatorRoom) -> [RoomReading] {
        let ids = Set(room.spaceIDs)
        let all = rooms.filter { ids.contains($0.space_id) }.flatMap { entry in
            entry.values.compactMap { RoomReading($0, source: $0.source ?? entry.source) }
        }
        return [TelemetryMetric.temperature, .co2, .humidity].compactMap { metric in
            all.filter { $0.metric == metric }.max { ($0.date ?? .distantPast) < ($1.date ?? .distantPast) }
        }
    }
    func name(for room: LocatorRoom) -> String? {
        for id in room.spaceIDs { if let name = room_names?.first(where: { $0.space_id == id })?.room, !name.isEmpty { return name } }
        return nil
    }
}

struct RoomReading: Identifiable, Equatable {
    let metric: TelemetryMetric
    let value: Double
    let date: Date?
    private let maxAge: TimeInterval
    var id: TelemetryMetric { metric }

    init?(_ value: LocatorOverlay.Value, source: String?) {
        guard source == "real", let metric = TelemetryMetric(rawValue: value.metric), value.value.isFinite else { return nil }
        self.metric = metric
        self.value = value.value
        date = value.measured_at.flatMap(MeasurementTime.parse)
        // Grenzen wie in „Raumklima live“. Werte von Home Assistant kommen ohne Sensor-ID.
        maxAge = value.provider == "vilisto" ? 7200 : value.sensor_id == nil ? 3600 : 900
    }
    /// Wird beim Anzeigen berechnet: Ein Wert veraltet auch, wenn gerade nichts nachgeladen werden kann.
    func isStale(at now: Date = Date()) -> Bool { date.map { now.timeIntervalSince($0) > maxAge } ?? true }
}
