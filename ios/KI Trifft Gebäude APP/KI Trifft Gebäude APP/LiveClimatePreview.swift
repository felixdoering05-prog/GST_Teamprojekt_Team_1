#if DEBUG
import CoreGraphics
import Foundation
import simd

/// Lokale Testdaten: vier Geschosse, 80 Räume, 171 Thermostate und ein passendes IFC-Modell (`-D21ClimatePreview`).
enum LiveClimatePreview {
    static var enabled: Bool { ProcessInfo.processInfo.arguments.contains("-D21ClimatePreview") }
    /// Feste Position in „Wo bin ich?“ (`-D21LocatorPreview`), weil der Simulator kein ARKit hat.
    /// `-D21LocatorRoom <0–79>` wählt den Raum. Raum 3 ist im Modell doppelt, Raum 5 hat keine Sensoren.
    static var locatorEnabled: Bool { enabled && ProcessInfo.processInfo.arguments.contains("-D21LocatorPreview") }
    private static var locatorRoom: Int { min(79, max(0, UserDefaults.standard.object(forKey: "D21LocatorRoom") == nil ? 3 : UserDefaults.standard.integer(forKey: "D21LocatorRoom"))) }
    static func locatorPosition(in model: LocatorModel) -> SIMD3<Float>? {
        guard let room = model.rooms.first(where: { $0.id == 1000 + locatorRoom * 10 }) else { return nil }
        return SIMD3(Float(room.center.x), Float(room.min_y) + 1.3, Float(room.center.y))
    }
    static var locatorCalibration: PlanCalibration {
        PlanCalibration(arA: .zero, modelA: .zero, arB: CGPoint(x: 5, y: 0), modelB: CGPoint(x: 5, y: 0), arFloorY: 1.3, floorBase: 0)
    }
    private static let floors = ["Erdgeschoss", "1. Obergeschoss", "2. Obergeschoss", "3. Obergeschoss"]
    private static let names = ["Sekretariat", "Labor Energieversorgung", "Büro", "Seminarraum", "Besprechung", "WC-H", "Hörsaal", "Werkstatt", "PC-Pool", "Teeküche"]
    private struct Room { let index: Int; var id: String { "c-\(index)" }; var code: String { "\(index / 20).\(String(format: "%02d", index % 20 + 1))" } }
    private static let rooms = (0..<80).map { Room(index: $0) }
    private static func temperature(_ i: Int) -> Double {
        if i == 7 { return 17.4 }; if i == 33 { return 28.6 }; if i == 61 { return 26.8 }
        return ((21.6 + 2.6 * sin(Double(i) * 1.7)) * 10).rounded() / 10
    }
    private static func iso(_ date: Date) -> String { ISO8601DateFormatter().string(from: date) }
    private static func age(_ i: Int) -> Double { i == 12 || i == 48 ? 3 * 3600 : Double(i % 13) * 60 }

    static func response(_ url: URL) -> Any? {
        guard enabled else { return nil }
        let now = Date()
        if url.path.hasSuffix("/telemetry/live") {
            var number = 1000
            return ["generated_at": iso(now), "sensors": 169, "unassigned": 2,
                    "thresholds": ["temperature": ["warning_min": 19, "warning_max": 26, "critical_min": 16, "critical_max": 28], "co2": ["warning_min": NSNull(), "warning_max": 1000, "critical_min": NSNull(), "critical_max": 1500]],
                    "floors": floors.enumerated().map { ["id": "f\($0.offset)", "name": $0.element, "level": $0.offset] },
                    "rooms": rooms.map { room -> [String: Any] in
                        let i = room.index, time = iso(now.addingTimeInterval(-age(i))), stale = age(i) > 7200
                        var values: [[String: Any]] = [["metric": "temperature", "value": temperature(i), "measured_at": time, "stale": stale, "provider": "vilisto"]]
                        var sensors: [[String: Any]] = (0..<(i < 9 ? 3 : 2)).map { k in
                            number += 1
                            return ["id": "s\(number)", "name": "Vilisto Thermostat \(number)", "sensor_code": "VILISTO-\(number)", "metric": "temperature", "provider": "vilisto", "value": temperature(i) + Double(k) * 0.4, "measured_at": time, "stale": stale]
                        }
                        if i % 10 == 3 {
                            values.append(["metric": "co2", "value": 520 + i * 13, "measured_at": time, "stale": false, "provider": "home-assistant"])
                            sensors.append(["id": "co2-\(i)", "name": "CO₂ Seminarraum", "sensor_code": "sensor.co2_\(i)", "metric": "co2", "provider": "home-assistant", "value": 520 + i * 13, "measured_at": time, "stale": false])
                        }
                        var result: [String: Any] = ["id": room.id, "name": names[i % 10], "room_code": room.code,
                                                     "floor_id": "f\(i / 20)", "values": values, "sensors": sensors]
                        if i == 7 {
                            result["heating"] = ["target_c": 21.0, "actual_c": temperature(i), "difference_c": 3.6,
                                                 "measured_at": time, "check_balancing": true]
                        }
                        return result
                    }]
        }
        if url.path.hasSuffix("/telemetry/history") {
            let items = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems ?? []
            let week = items.contains { $0.name == "hours" && $0.value == "168" }, single = items.contains { $0.name == "room" }
            let step = week ? 14400.0 : 3600.0, count = week ? 42 : 24
            func points(_ base: Double, _ swing: Double) -> [[String: Any]] {
                (0..<count).map { i in
                    let time = now.addingTimeInterval(Double(i - count + 1) * step), hour = Double(Calendar.current.component(.hour, from: time))
                    let value = base + swing * sin((hour - 8) / 24 * 2 * .pi)
                    return ["time": iso(time), "avg": value, "min": value - swing * (single ? 0.3 : 1.6), "max": value + swing * (single ? 0.3 : 1.9), "count": single ? 2 : 80]
                }
            }
            return ["series": ["temperature": points(21.6, 1.8), "co2": points(700, 180)]]
        }
        if url.path.hasSuffix("/sensor-overlay") {
            return ["document_id": 2001, "generated_at": iso(now), "room_names": [["space_id": 1030, "room": "Seminarraum Nala", "room_id": "c-3"]],
                    "rooms": rooms.filter { !locatorEnabled || $0.index != 5 }.map { room -> [String: Any] in
                let i = room.index, time = iso(now.addingTimeInterval(-age(i)))
                // Der Sensor von Raum 3 hängt am doppelten Raum.
                if locatorEnabled, i == 3 {
                    return ["space_id": 9000, "room": names[3], "room_id": room.id, "device_id": "", "source": "mixed", "hardware": "sensor", "updated_at": time, "stale": false,
                            "values": [["metric": "temperature", "label": "Temperatur", "value": 22.4, "unit": "°C", "measured_at": time, "source": "real", "provider": "vilisto", "sensor_id": "s1"],
                                       ["metric": "co2", "label": "CO₂", "value": 1180, "unit": "ppm", "measured_at": iso(now.addingTimeInterval(-7200)), "source": "real"],
                                       ["metric": "humidity", "label": "Luftfeuchte", "value": 41, "unit": "%", "measured_at": time, "source": "demo", "sensor_id": "s2"]]]
                }
                return ["space_id": 1000 + i * 10, "room": names[i % 10], "room_id": room.id, "device_id": "", "source": "real", "hardware": "sensor", "updated_at": time, "stale": age(i) > 7200,
                        "values": [["metric": "temperature", "label": "Temperatur", "value": temperature(i), "unit": "°C", "measured_at": time]]]
            }]
        }
        return nil
    }

    /// Einfaches Gebäude: je Raum ein IFCSPACE, je Geschoss eine Bodenplatte.
    static var ifc: Data {
        var lines = WorkflowPreview.ifcWall
        guard var text = String(data: lines, encoding: .utf8) else { return lines }
        var extra = ""
        for floor in 0..<4 {
            let n = 100 + floor * 10
            extra += """
            #\(n)=IFCCARTESIANPOINT((25.,6.,\(Double(floor) * 3.5 - 0.3)));
            #\(n + 1)=IFCAXIS2PLACEMENT3D(#\(n),#3,#4);
            #\(n + 2)=IFCLOCALPLACEMENT($,#\(n + 1));
            #\(n + 3)=IFCRECTANGLEPROFILEDEF(.AREA.,'Platte',#11,50.,12.);
            #\(n + 4)=IFCEXTRUDEDAREASOLID(#\(n + 3),#5,#3,0.3);
            #\(n + 5)=IFCSHAPEREPRESENTATION(#7,'Body','SweptSolid',(#\(n + 4)));
            #\(n + 6)=IFCPRODUCTDEFINITIONSHAPE($,$,(#\(n + 5)));
            #\(n + 7)=IFCSLAB('4YvctVUKr0kugbFTf53O9\(floor)',$,'Decke \(floor)',$,$,#\(n + 2),#\(n + 6),$,.FLOOR.);

            """
        }
        for room in rooms {
            let i = room.index, n = 1000 + i * 10, column = i % 10, row = (i % 20) / 10
            extra += """
            #\(n + 1)=IFCCARTESIANPOINT((\(Double(column) * 5 + 2.5),\(Double(row) * 6 + 3),\(Double(i / 20) * 3.5)));
            #\(n + 2)=IFCAXIS2PLACEMENT3D(#\(n + 1),#3,#4);
            #\(n + 3)=IFCLOCALPLACEMENT($,#\(n + 2));
            #\(n + 4)=IFCRECTANGLEPROFILEDEF(.AREA.,'Raum',#11,4.8,5.8);
            #\(n + 5)=IFCEXTRUDEDAREASOLID(#\(n + 4),#5,#3,3.);
            #\(n + 6)=IFCSHAPEREPRESENTATION(#7,'Body','SweptSolid',(#\(n + 5)));
            #\(n + 7)=IFCPRODUCTDEFINITIONSHAPE($,$,(#\(n + 6)));
            #\(n)=IFCSPACE('5YvctVUKr0kugbFTf53\(String(format: "%03d", i))',$,'\(room.code)',$,$,#\(n + 3),#\(n + 7),'Raum',.ELEMENT.,.INTERNAL.,$);

            """
        }
        if locatorEnabled {
            // Vier Geschosse. Raum 0 liegt in einem Bereich (verschachtelt), Raum 1 hat kein Geschoss, Raum 3 ist doppelt.
            for floor in 0..<4 {
                let ids = rooms.filter { $0.index / 20 == floor && $0.index > 1 }.map { "#\(1000 + $0.index * 10)" } + (floor == 0 ? ["#9000", "#9010"] : [])
                extra += "#\(9100 + floor)=IFCBUILDINGSTOREY('6YvctVUKr0kugbFTf53O9\(floor)',$,'\(["Erdgeschoss", "1. OG", "2. OG", "3. OG"][floor])',$,$,$,$,$,.ELEMENT.,\(Double(floor) * 3.5));\n"
                extra += "#\(9110 + floor)=IFCRELAGGREGATES('7YvctVUKr0kugbFTf53O9\(floor)',$,$,$,#\(9100 + floor),(\(ids.joined(separator: ","))));\n"
            }
            extra += "#9000=IFCSPACE('8YvctVUKr0kugbFTf53O90',$,'0.04',$,$,#1033,#1037,'Raum',.ELEMENT.,.INTERNAL.,$);\n"
            extra += "#9010=IFCSPACE('8YvctVUKr0kugbFTf53O91',$,'Bereich',$,$,$,$,$,.ELEMENT.,.INTERNAL.,$);\n"
            extra += "#9120=IFCRELAGGREGATES('7YvctVUKr0kugbFTf53O9A',$,$,$,#9010,(#1000));\n"
        }
        text = text.replacingOccurrences(of: "ENDSEC;\nEND-ISO", with: extra + "ENDSEC;\nEND-ISO")
        lines = Data(text.utf8)
        return lines
    }
}
#endif
