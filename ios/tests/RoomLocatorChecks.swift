// Prüft Räume, Geschosse und Messwerte für „Wo bin ich?“ ohne iPhone:
// swiftc -parse-as-library TelemetryModels.swift RoomLocatorModel.swift RoomLocatorChecks.swift
import Foundation

@main struct RoomLocatorChecks {
    static func square(_ x: Double, _ size: Double) -> String { "[\(x),0,\(x + size),0,\(x + size),\(size),\(x),0,\(x + size),\(size),\(x),\(size)]" }
    static func main() throws {
        let json = """
        {"rooms":[
          {"id":1,"number":"016","name":"016 · Lager","storey":"EG","storey_id":10,"min_y":0,"max_y":3,"tris":\(square(0, 5))},
          {"id":2,"number":"016","name":"016 · Lager","storey":"EG","storey_id":10,"min_y":0,"max_y":3,"tris":\(square(0, 5)),"twin_of":1},
          {"id":3,"number":"Bereich","name":"Bereich","storey":"EG","storey_id":10,"min_y":0,"max_y":3,"tris":\(square(0, 20))},
          {"id":4,"number":"S","name":"S · Schacht","storey":"EG","storey_id":10,"min_y":-4,"max_y":9,"tris":\(square(30, 2))},
          {"id":5,"number":"101","name":"101","storey":"OG","storey_id":20,"min_y":3.5,"max_y":6.5,"tris":\(square(0, 5))},
          {"id":6,"name":"Alt","storey":"","storey_id":0,"min_y":20,"max_y":23,"tris":\(square(50, 5)),"twin_of":999}
        ],"storeys":[{"id":30,"name":"Leer","elevation":0},{"id":10,"name":"EG","elevation":-50},{"id":20,"name":"OG","elevation":3500},{"id":40,"name":"Ohne Höhe","elevation":null}],"truncated":false}
        """
        let model = try JSONDecoder().decode(LocatorModel.self, from: Data(json.utf8))
        let rooms = model.mergedRooms
        precondition(rooms.map(\.id) == [1, 3, 4, 5, 6] && rooms[0].spaceIDs == [1, 2] && rooms[4].spaceIDs == [6])
        precondition(model.rooms.count == 6, "Der Zuordnungsdialog sieht weiterhin alle Räume")
        precondition(model.floors.map(\.id) == [10, 20, 0] && model.floors[0].base == 0, "Ein tiefer Schacht verschiebt das Geschoss nicht")

        precondition(model.defaultFloorID == 10, "Vorauswahl nach IFC-Höhe, nur Geschosse mit Räumen")

        func at(_ x: Double, _ floor: Int, _ base: Double) -> Int? { LocatorModel.room(at: CGPoint(x: x, y: 1), floor: floor, base: base, in: rooms)?.id }
        precondition(at(2, 10, 0) == 1, "Kleinster Raum gewinnt gegen Bereich")
        precondition(at(10, 10, 0) == 3 && at(2, 20, 3.5) == 5)
        precondition(at(31, 20, 3.5) == 4, "Durchgehender Schacht ist auch im OG da")
        precondition(at(45, 10, 0) == nil)

        precondition(rooms[0].renamed("Werkstatt").name == "016 · Werkstatt")
        precondition(rooms[0].renamed("016 · Werkstatt").name == "016 · Werkstatt" && rooms[0].renamed("016").name == "016")
        precondition(rooms[0].renamed("0161 Labor").name == "016 · 0161 Labor" && rooms[4].renamed("Neu").name == "Neu")

        let now = Date()
        func iso(_ age: TimeInterval) -> String { MeasurementTime.string(now.addingTimeInterval(-age)) }
        let overlayJSON = """
        {"rooms":[
          {"space_id":1,"source":"demo","values":[{"metric":"temperature","value":99,"measured_at":"\(iso(1))"},{"metric":"unbekannt","value":1,"measured_at":null}]},
          {"space_id":2,"source":"mixed","values":[
            {"metric":"temperature","value":21,"measured_at":"\(iso(7000))","source":"real","provider":"vilisto","sensor_id":"a"},
            {"metric":"co2","value":800,"measured_at":"\(iso(3000))","source":"real"},
            {"metric":"humidity","value":40,"measured_at":"\(iso(1000))","source":"demo","sensor_id":"b"}]},
          {"space_id":5,"source":"real","values":[{"metric":"temperature","value":20,"measured_at":null}]}
        ],"room_names":[{"space_id":2,"room":"Werkstatt","room_id":"r"}]}
        """
        let overlay = try JSONDecoder().decode(LocatorOverlay.self, from: Data(overlayJSON.utf8))
        let values = overlay.readings(for: rooms[0])
        precondition(values.map(\.metric) == [.temperature, .co2], "Demowerte werden nie angezeigt")
        precondition(values[0].value == 21, "Echter Wert, auch vom doppelten Raum")
        precondition(values.map { $0.isStale(at: now) } == [false, false])
        precondition(values.map { $0.isStale(at: now.addingTimeInterval(1000)) } == [true, true], "Werte veralten ohne neue Daten")
        precondition(overlay.name(for: rooms[0]) == "Werkstatt")
        precondition(overlay.readings(for: rooms[1]).isEmpty && overlay.name(for: rooms[1]) == nil)
        precondition(overlay.readings(for: rooms[3])[0].isStale(at: now), "Ohne Messzeit gilt ein Wert als veraltet")
        let old = try JSONDecoder().decode(LocatorOverlay.self, from: Data(#"{"rooms":[]}"#.utf8))
        precondition(old.name(for: rooms[0]) == nil)
        print("RoomLocator: alle Prüfungen bestanden")
    }
}
