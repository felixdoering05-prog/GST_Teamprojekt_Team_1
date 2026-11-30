import Charts
import SwiftUI

// Live-Raumklima für Gebäude mit vielen Sensoren (z. B. 171 Vilisto-Thermostate im D21):
// erst der Überblick, dann die auffälligen Räume, danach alle Räume als Kacheln je Geschoss.
// Daten: telemetry/live (alle Räume) und telemetry/history (Verläufe).

struct LiveClimate: Decodable {
    struct Floor: Decodable, Identifiable { let id: String; let name: String?; let level: FlexNumber? }
    struct Value: Decodable { let metric: TelemetryMetric; let value: Double; let measured_at: String; let stale: Bool; let provider: String }
    struct Sensor: Decodable, Identifiable {
        let id: String; let name: String; let sensor_code: String; let metric: TelemetryMetric
        let provider: String; let value: Double?; let measured_at: String?; let stale: Bool
    }
    struct Heating: Decodable {
        let target_c: Double
        let actual_c: Double
        let difference_c: Double
        let measured_at: String
        let check_balancing: Bool
    }
    struct Room: Decodable, Identifiable {
        let id: String; let name: String?; let room_code: String?; let floor_id: String?
        let values: [Value]; let sensors: [Sensor]
        let heating: Heating?
        func value(_ metric: TelemetryMetric) -> Value? { values.first { $0.metric == metric } }
        var title: String {
            if let name, !name.isEmpty { return name }
            return room_code.flatMap { $0.isEmpty ? nil : $0 } ?? tr("Raum ohne Namen")
        }
        /// Raumnummer, falls sie zusätzlich zum Namen etwas sagt. „ROOM-…“ vergibt der Server automatisch.
        var code: String? { room_code.flatMap { $0.isEmpty || $0 == title || $0.hasPrefix("ROOM-") ? nil : $0 } }
    }
    let generated_at: String
    let thresholds: [String: MetricThreshold]
    let floors: [Floor]
    let sensors: Int
    let unassigned: Int
    let rooms: [Room]

    /// Nur Messgrößen, für die es Werte gibt.
    var metrics: [TelemetryMetric] { [.temperature, .humidity, .co2].filter { metric in rooms.contains { $0.value(metric) != nil } } }
}

struct ClimateHistory: Decodable {
    struct Point: Decodable, Identifiable {
        let time: String; let avg: Double; let min: Double; let max: Double; let count: Int
        var id: String { time }
        var date: Date { MeasurementTime.parse(time) ?? .distantPast }
    }
    let series: [String: [Point]]
}

/// Einordnung eines Werts in den Zielbereich des Projekts.
enum ClimateState: CaseIterable, Identifiable {
    case low, ok, high, stale
    var id: Self { self }
    init(_ value: LiveClimate.Value, _ limits: MetricThreshold?) {
        if value.stale { self = .stale }
        else if let min = limits?.warning_min, value.value < min { self = .low }
        else if let max = limits?.warning_max, value.value > max { self = .high }
        else { self = .ok }
    }
    func title(_ metric: TelemetryMetric) -> String {
        switch self {
        case .low: metric == .humidity ? tr("Zu trocken") : tr("Zu kalt")
        case .ok: tr("Im Bereich")
        case .high: metric == .temperature ? tr("Zu warm") : metric == .humidity ? tr("Zu feucht") : tr("Erhöht")
        case .stale: tr("Veraltet")
        }
    }
    func symbol(_ metric: TelemetryMetric) -> String {
        switch self {
        case .low: metric == .humidity ? "drop" : "snowflake"
        case .ok: "checkmark.circle"
        case .high: metric == .temperature ? "flame" : metric == .humidity ? "humidity.fill" : "wind"
        case .stale: "clock.badge.exclamationmark"
        }
    }
}

/// Farbe nur als Lage zum Zielbereich: Blau darunter, Rot darüber, neutral in der Mitte.
/// Der Wert steht immer als Text dabei, Abweichungen zusätzlich als Symbol.
enum ClimateTint {
    static let low = Color(red: 0.16, green: 0.47, blue: 0.84)
    static let high = Color(red: 0.82, green: 0.26, blue: 0.23)
    static let neutral = Color.primary.opacity(0.05)
    /// Im Zielbereich nur ein Hauch Farbe, außerhalb deutlich: So fallen nur echte Abweichungen auf.
    static func color(_ value: Double, _ limits: MetricThreshold?) -> Color {
        guard let limits else { return neutral }
        if let min = limits.warning_min, value < min {
            let reach = Swift.max(min - (limits.critical_min ?? min - 1), 0.1)
            return low.opacity(0.34 + 0.2 * Swift.min((min - value) / reach, 1))
        }
        if let max = limits.warning_max, value > max {
            let reach = Swift.max((limits.critical_max ?? max + 1) - max, 0.1)
            return high.opacity(0.34 + 0.2 * Swift.min((value - max) / reach, 1))
        }
        guard let min = limits.warning_min, let max = limits.warning_max, max > min else { return neutral }
        let position = (value - (min + max) / 2) / ((max - min) / 2)
        return abs(position) < 0.25 ? neutral : (position < 0 ? low : high).opacity(0.03 + 0.08 * abs(position))
    }
}

func climateText(_ value: Double, _ metric: TelemetryMetric) -> String {
    value.formatted(.number.precision(.fractionLength(metric == .temperature ? 1 : 0))) + " " + metric.unit
}
private func climateTime(_ text: String) -> Date? { MeasurementTime.parse(text) }
private func providerName(_ provider: String) -> String {
    switch provider { case "vilisto": "Vilisto"; case "home-assistant": "Home Assistant"; default: tr("Sensor") }
}

/// Zusammenfassung einer Messgröße über alle Räume.
struct ClimateSummary {
    struct Entry: Identifiable { let room: LiveClimate.Room; let value: LiveClimate.Value; let state: ClimateState; var id: String { room.id } }
    let metric: TelemetryMetric
    let limits: MetricThreshold?
    let entries: [Entry]
    init(_ data: LiveClimate, _ metric: TelemetryMetric) {
        let limits = data.thresholds[metric.rawValue]
        self.metric = metric; self.limits = limits
        entries = data.rooms.compactMap { room in room.value(metric).map { Entry(room: room, value: $0, state: ClimateState($0, limits)) } }
    }
    /// Veraltete Werte zählen nicht zum aktuellen Durchschnitt.
    var fresh: [Entry] { entries.filter { $0.state != .stale } }
    var average: Double? { fresh.isEmpty ? nil : fresh.map(\.value.value).reduce(0, +) / Double(fresh.count) }
    var range: (Double, Double)? {
        let values = fresh.map(\.value.value)
        guard let low = values.min(), let high = values.max() else { return nil }
        return (low, high)
    }
    var newest: Date? { entries.compactMap { climateTime($0.value.measured_at) }.max() }
    func count(_ state: ClimateState) -> Int { entries.filter { $0.state == state }.count }
    func distance(_ entry: Entry) -> Double {
        switch entry.state {
        case .low: (limits?.warning_min ?? entry.value.value) - entry.value.value
        case .high: entry.value.value - (limits?.warning_max ?? entry.value.value)
        default: 0
        }
    }
    /// Außerhalb des Zielbereichs, größte Abweichung zuerst.
    var outliers: [Entry] { entries.filter { $0.state == .low || $0.state == .high }.sorted { distance($0) > distance($1) } }
}

// MARK: - Dashboard

struct LiveClimateView: View {
    let building: Building
    @ObservedObject var account: AccountModel
    let open: (String) -> Void
    @State private var data: LiveClimate?
    @State private var history: ClimateHistory?
    @State private var problem: String?
    @State private var metric: TelemetryMetric = .temperature
    @State private var filter: ClimateState?
    @State private var search = ""
    @State private var selected: LiveClimate.Room?
    @Environment(\.scenePhase) private var scenePhase

    var body: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 18) {
                if let problem {
                    Label(data == nil ? problem : problem + " " + tr("Angezeigt wird der letzte geladene Stand."), systemImage: "exclamationmark.icloud")
                        .font(.footnote).foregroundStyle(.orange)
                }
                if let data {
                    if data.metrics.isEmpty { emptyState } else { content(data) }
                } else if problem == nil {
                    ProgressView("Raumklima wird geladen …").frame(maxWidth: .infinity).padding(.top, 60)
                } else {
                    Button("Erneut laden") { Task { await load() } }.buttonStyle(.bordered)
                }
            }.padding(16)
        }
        .background(Color(uiColor: .systemGroupedBackground))
        .searchable(text: $search, prompt: "Raum suchen")
        .refreshable { await load(); await loadHistory() }
        .task(id: building.id) {
            var round = 0
            while !Task.isCancelled {
                if scenePhase != .background {
                    await load()
                    // Verläufe ändern sich langsam: alle fünf Minuten.
                    if round % 5 == 0 { await loadHistory() }
                    round += 1
                }
                do { try await Task.sleep(for: .seconds(60)) } catch { return }
            }
        }
        .sheet(item: $selected) { room in
            RoomClimateSheet(building: building, account: account, roomID: room.id, metric: metric, initial: data) { selected = nil; open("Raum:" + room.id) }
        }
    }

    private var emptyState: some View {
        ContentUnavailableView {
            Label("Noch keine Raumwerte", systemImage: "sensor")
        } description: {
            Text("Sobald Sensoren einem Raum zugeordnet sind und Werte senden, erscheinen sie hier.")
        } actions: { Button("Sensoren einrichten") { open("Sensorik") } }
    }

    @ViewBuilder private func content(_ data: LiveClimate) -> some View {
        let shownMetric = data.metrics.contains(metric) ? metric : data.metrics[0]
        let summary = ClimateSummary(data, shownMetric)
        if search.isEmpty {
            if data.metrics.count > 1 {
                Picker("Messgröße", selection: Binding(get: { shownMetric }, set: { metric = $0; filter = nil })) {
                    ForEach(data.metrics, id: \.self) { Text(LocalizedStringKey($0.title)).tag($0) }
                }.pickerStyle(.segmented)
            }
            ClimateHero(summary: summary, roomCount: data.rooms.count)
            if shownMetric == .temperature { heatingChecks(data) }
            stateFilters(summary)
            if filter == nil {
                outliers(summary)
                if let points = history?.series[shownMetric.rawValue], points.count > 1 {
                    VStack(alignment: .leading, spacing: 10) {
                        Text("Letzte 24 Stunden").font(.headline)
                        ClimateTrendChart(points: points, metric: shownMetric, limits: summary.limits, week: false, band: shownMetric == .temperature ? tr("Kühlster bis wärmster Raum") : tr("Niedrigster bis höchster Raum"))
                    }.padding(16).d21Card()
                }
            }
        }
        tiles(data, summary)
        footer(data)
    }

    @ViewBuilder private func heatingChecks(_ data: LiveClimate) -> some View {
        let rooms = data.rooms.filter { $0.heating?.check_balancing == true }
            .sorted { ($0.heating?.difference_c ?? 0) > ($1.heating?.difference_c ?? 0) }
        if !rooms.isEmpty {
            DisclosureGroup {
                ForEach(rooms) { room in
                    Button { selected = room } label: {
                        HStack(spacing: 12) {
                            VStack(alignment: .leading, spacing: 3) {
                                Text([room.code, room.title].compactMap { $0 }.joined(separator: " · "))
                                    .font(.subheadline.weight(.semibold))
                                if let heating = room.heating {
                                    Text("\(climateText(heating.difference_c, .temperature)) unter Soll")
                                        .font(.caption).foregroundStyle(.secondary)
                                }
                            }
                            Spacer(minLength: 0)
                            Image(systemName: "chevron.right").font(.caption).foregroundStyle(.secondary)
                        }.frame(minHeight: 44)
                    }.buttonStyle(.plain)
                }
            } label: {
                VStack(alignment: .leading, spacing: 3) {
                    Label("Hydraulischen Abgleich prüfen", systemImage: "thermometer.medium").font(.headline)
                    Text(rooms.count == 1 ? LocalizedStringKey("1 Raum") : "\(rooms.count) Räume")
                        .font(.caption).foregroundStyle(.secondary)
                }
            }.padding(16).d21Card()
        }
    }

    private func stateFilters(_ summary: ClimateSummary) -> some View {
        let states = ClimateState.allCases.filter { $0 == .ok || summary.count($0) > 0 || filter == $0 }
        return LazyVGrid(columns: [GridItem(.flexible(), spacing: 10), GridItem(.flexible(), spacing: 10)], spacing: 10) {
            ForEach(states) { state in
                let active = filter == state
                Button { withAnimation(.snappy) { filter = active ? nil : state } } label: {
                    HStack(spacing: 10) {
                        Image(systemName: state.symbol(summary.metric)).font(.body.weight(.semibold)).foregroundStyle(stateColor(state)).frame(width: 24)
                        VStack(alignment: .leading, spacing: 0) {
                            Text("\(summary.count(state))").font(.title3.bold()).monospacedDigit()
                            Text(state.title(summary.metric)).font(.caption).foregroundStyle(.secondary).lineLimit(1).minimumScaleFactor(0.8)
                        }
                        Spacer(minLength: 0)
                        if active { Image(systemName: "xmark.circle.fill").foregroundStyle(.secondary) }
                    }
                    .padding(12).frame(maxWidth: .infinity, alignment: .leading).d21Card(cornerRadius: 18)
                    .overlay { if active { RoundedRectangle(cornerRadius: 18, style: .continuous).strokeBorder(d21Accent, lineWidth: 2) } }
                }
                .buttonStyle(BuildingTileButtonStyle()).foregroundStyle(.primary)
                .accessibilityLabel("\(state.title(summary.metric)): \(summary.count(state))").accessibilityAddTraits(active ? .isSelected : [])
                .accessibilityHint("Zeigt nur diese Räume")
            }
        }
    }

    @ViewBuilder private func outliers(_ summary: ClimateSummary) -> some View {
        let list = summary.outliers
        if !list.isEmpty {
            VStack(alignment: .leading, spacing: 0) {
                Text("Auffällige Räume").font(.headline).padding(.bottom, 6)
                ForEach(list.prefix(5)) { entry in
                    Button { selected = entry.room } label: {
                        HStack(spacing: 12) {
                            Image(systemName: entry.state.symbol(summary.metric)).foregroundStyle(stateColor(entry.state)).frame(width: 24)
                            VStack(alignment: .leading, spacing: 1) {
                                Text(entry.room.title).font(.subheadline.weight(.semibold)).lineLimit(1)
                                Text(gapText(summary, entry)).font(.caption).foregroundStyle(.secondary)
                            }
                            Spacer(minLength: 8)
                            Text(climateText(entry.value.value, summary.metric)).font(.headline).monospacedDigit()
                            Image(systemName: "chevron.right").font(.caption.weight(.semibold)).foregroundStyle(.tertiary)
                        }.padding(.vertical, 9).contentShape(Rectangle())
                    }.buttonStyle(.plain).accessibilityElement(children: .combine)
                    if entry.id != list.prefix(5).last?.id { Divider().padding(.leading, 36) }
                }
                if list.count > 5 {
                    Text("und \(list.count - 5) weitere, siehe Filter oben").font(.caption).foregroundStyle(.secondary).padding(.top, 8)
                }
            }.padding(16).d21Card()
        }
    }
    private func gapText(_ summary: ClimateSummary, _ entry: ClimateSummary.Entry) -> String {
        let gap = climateText(summary.distance(entry), summary.metric)
        return entry.state == .low ? tr("\(gap) unter dem Zielbereich") : tr("\(gap) über dem Zielbereich")
    }

    private struct FloorGroup: Identifiable { let id: String; let name: String; let entries: [ClimateSummary.Entry] }
    private func groups(_ data: LiveClimate, _ summary: ClimateSummary) -> [FloorGroup] {
        let shown = summary.entries.filter { entry in
            (filter == nil || entry.state == filter) &&
                (search.isEmpty || (entry.room.title + " " + (entry.room.code ?? "")).localizedCaseInsensitiveContains(search))
        }.sorted { a, b in
            let left = a.room.code ?? a.room.title, right = b.room.code ?? b.room.title
            return left.localizedStandardCompare(right) == .orderedAscending
        }
        let floors = data.floors.sorted { ($0.level?.value ?? 0, $0.name ?? "") < ($1.level?.value ?? 0, $1.name ?? "") }
        let known = Set(floors.map(\.id))
        var result = floors.map { floor in FloorGroup(id: floor.id, name: floor.name ?? tr("Geschoss"), entries: shown.filter { $0.room.floor_id == floor.id }) }
        result.append(FloorGroup(id: "", name: data.floors.isEmpty ? tr("Alle Räume") : tr("Ohne Geschoss"), entries: shown.filter { $0.room.floor_id.map { !known.contains($0) } ?? true }))
        return result.filter { !$0.entries.isEmpty }
    }

    @ViewBuilder private func tiles(_ data: LiveClimate, _ summary: ClimateSummary) -> some View {
        let list = groups(data, summary)
        if list.isEmpty {
            Text(search.isEmpty ? "Keine Räume mit diesem Status." : "Kein Raum mit Messwert gefunden.").font(.subheadline).foregroundStyle(.secondary).frame(maxWidth: .infinity).padding(24)
        } else { ClimateLegend(metric: summary.metric, limits: summary.limits) }
        ForEach(list) { group in
            VStack(alignment: .leading, spacing: 10) {
                let fresh = group.entries.filter { $0.state != .stale }
                HStack(alignment: .firstTextBaseline) {
                    Text(group.name).font(.headline)
                    Spacer()
                    if filter == nil, search.isEmpty, !fresh.isEmpty {
                        Text("Ø \(climateText(fresh.map(\.value.value).reduce(0, +) / Double(fresh.count), summary.metric))").font(.subheadline).foregroundStyle(.secondary).monospacedDigit()
                    }
                }
                LazyVGrid(columns: [GridItem(.adaptive(minimum: 100), spacing: 8)], spacing: 8) {
                    ForEach(group.entries) { entry in
                        Button { selected = entry.room } label: { ClimateTile(entry: entry, metric: summary.metric, limits: summary.limits) }
                            .buttonStyle(BuildingTileButtonStyle())
                    }
                }
            }
        }
    }

    private func footer(_ data: LiveClimate) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text("\(data.sensors) Sensoren in Räumen")
            if data.unassigned > 0 { Text("\(data.unassigned) Sensoren ohne Raum, zuordnen unter Sensoren") }
            Text("Die Ansicht lädt jede Minute neu. Neue Werte kommen so oft, wie die Sensoren senden. Vilisto wird in größeren Abständen abgefragt. Thermostate messen am Heizkörper und können von der Raumtemperatur abweichen.")
        }.font(.caption).foregroundStyle(.secondary)
    }

    private func load() async {
        do { data = try await account.request("buildings/\(building.id)/telemetry/live"); problem = nil }
        catch { if !Task.isCancelled { problem = error.localizedDescription } }
    }
    private func loadHistory() async {
        if let value: ClimateHistory = try? await account.request("buildings/\(building.id)/telemetry/history?hours=24"), !Task.isCancelled { history = value }
    }
}

private func stateColor(_ state: ClimateState) -> Color {
    switch state { case .low: ClimateTint.low; case .ok: d21Accent; case .high: ClimateTint.high; case .stale: .orange }
}

// MARK: - Bausteine

private struct ClimateHero: View {
    let summary: ClimateSummary
    let roomCount: Int
    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(summary.metric == .temperature ? "Durchschnitt aller Räume" : LocalizedStringKey(summary.metric.title)).font(.subheadline).foregroundStyle(.secondary)
            Text(summary.average.map { climateText($0, summary.metric) } ?? "–")
                .font(.system(size: 48, weight: .bold, design: .rounded)).minimumScaleFactor(0.6).lineLimit(1)
                .contentTransition(.numericText())
            if let range = summary.range {
                Text("Von \(climateText(range.0, summary.metric)) bis \(climateText(range.1, summary.metric))").font(.subheadline).monospacedDigit()
            } else {
                Text("Zurzeit gibt es keine aktuellen Werte.").font(.subheadline).foregroundStyle(.orange)
            }
            HStack(spacing: 6) {
                Text("\(summary.fresh.count) von \(roomCount) Räumen aktuell")
                if let newest = summary.newest { Text("·"); Text("Stand \(newest.formatted(date: Calendar.current.isDateInToday(newest) ? .omitted : .abbreviated, time: .shortened))") }
            }.font(.caption).foregroundStyle(.secondary).monospacedDigit()
        }
        .padding(18).frame(maxWidth: .infinity, alignment: .leading).d21Card()
        .accessibilityElement(children: .combine)
    }
}

private struct ClimateTile: View {
    let entry: ClimateSummary.Entry
    let metric: TelemetryMetric
    let limits: MetricThreshold?
    private var stale: Bool { entry.state == .stale }
    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack(spacing: 4) {
                Text(entry.room.code ?? entry.room.title).font(.caption2.weight(.semibold)).lineLimit(1)
                Spacer(minLength: 0)
                if entry.state != .ok { Image(systemName: entry.state.symbol(metric)).font(.caption2.weight(.bold)) }
            }
            Text(climateText(entry.value.value, metric)).font(.system(.body, design: .rounded, weight: .bold)).monospacedDigit().lineLimit(1).minimumScaleFactor(0.7)
            Text(entry.room.code == nil ? " " : entry.room.title).font(.caption2).lineLimit(1).opacity(0.75)
        }
        .foregroundStyle(stale ? Color.secondary : Color.primary)
        .padding(10).frame(maxWidth: .infinity, alignment: .leading)
        .background(stale ? Color.clear : ClimateTint.color(entry.value.value, limits))
        .background(Color(uiColor: .secondarySystemGroupedBackground))
        .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
        .overlay { if stale { RoundedRectangle(cornerRadius: 14, style: .continuous).strokeBorder(Color.secondary.opacity(0.4), style: StrokeStyle(lineWidth: 1, dash: [4, 3])) } }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(entry.room.code ?? "") \(entry.room.title), \(climateText(entry.value.value, metric)), \(entry.state.title(metric))")
    }
}

private struct ClimateLegend: View {
    let metric: TelemetryMetric
    let limits: MetricThreshold?
    private var target: String? {
        switch (limits?.warning_min, limits?.warning_max) {
        case let (low?, high?): tr("Zielbereich \(low.formatted()) bis \(climateNumber(high))")
        case let (nil, high?): tr("Zielbereich bis \(climateNumber(high))")
        case let (low?, nil): tr("Zielbereich ab \(climateNumber(low))")
        default: nil
        }
    }
    private func climateNumber(_ value: Double) -> String { value.formatted() + " " + metric.unit }
    var body: some View {
        if let target {
            HStack(spacing: 6) {
                if limits?.warning_min != nil { swatch([ClimateTint.low.opacity(0.44)]); Text("darunter") }
                swatch(limits?.warning_min == nil ? [ClimateTint.neutral] : [ClimateTint.low.opacity(0.11), ClimateTint.neutral, ClimateTint.high.opacity(0.11)])
                Text(target)
                if limits?.warning_max != nil { swatch([ClimateTint.high.opacity(0.44)]); Text("darüber") }
            }.font(.caption).foregroundStyle(.secondary).lineLimit(1).minimumScaleFactor(0.7).accessibilityElement(children: .combine)
        }
    }
    private func swatch(_ colors: [Color]) -> some View {
        HStack(spacing: 0) { ForEach(colors.indices, id: \.self) { Rectangle().fill(colors[$0]) } }
            .background(Color(uiColor: .secondarySystemGroupedBackground)).frame(width: 18, height: 12).clipShape(RoundedRectangle(cornerRadius: 3)).accessibilityHidden(true)
    }
}

/// Mittelwert als Linie, Spanne als Fläche. Tippen oder Ziehen zeigt die genauen Werte.
struct ClimateTrendChart: View {
    let points: [ClimateHistory.Point]
    let metric: TelemetryMetric
    let limits: MetricThreshold?
    let week: Bool
    /// Bedeutung der Fläche; nil ohne Fläche.
    let band: String?
    @State private var picked: Date?
    private var active: ClimateHistory.Point? {
        guard let picked else { return nil }
        return points.min { abs($0.date.timeIntervalSince(picked)) < abs($1.date.timeIntervalSince(picked)) }
    }
    private var domain: ClosedRange<Double> {
        let low = points.map { band == nil ? $0.avg : $0.min }.min() ?? 0, high = points.map { band == nil ? $0.avg : $0.max }.max() ?? 1
        let pad = Swift.max((high - low) * 0.12, metric == .temperature ? 0.5 : 5)
        return (low - pad)...(high + pad)
    }
    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Group {
                if let active {
                    Text("\(active.date.formatted(week ? .dateTime.weekday().hour().minute() : .dateTime.hour().minute())): Ø \(climateText(active.avg, metric))" + (band == nil || active.count < 2 ? "" : " (\(climateText(active.min, metric)) – \(climateText(active.max, metric)))"))
                        .foregroundStyle(.primary)
                } else {
                    Text("Für genaue Werte das Diagramm berühren").foregroundStyle(.secondary)
                }
            }.font(.caption).monospacedDigit().lineLimit(1).minimumScaleFactor(0.8)
            Chart {
                ForEach(points) { point in
                    if band != nil {
                        AreaMark(x: .value("Zeit", point.date), yStart: .value("Minimum", point.min), yEnd: .value("Maximum", point.max))
                            .interpolationMethod(.monotone).foregroundStyle(d21Accent.opacity(0.16))
                    }
                    LineMark(x: .value("Zeit", point.date), y: .value("Mittelwert", point.avg))
                        .interpolationMethod(.monotone).foregroundStyle(d21Accent).lineStyle(StrokeStyle(lineWidth: 2, lineCap: .round, lineJoin: .round))
                }
                ForEach([limits?.warning_min, limits?.warning_max].compactMap { $0 }.filter { domain.contains($0) }, id: \.self) { limit in
                    RuleMark(y: .value("Grenze", limit)).foregroundStyle(.secondary.opacity(0.6)).lineStyle(StrokeStyle(lineWidth: 1, dash: [4, 4]))
                }
                if let active {
                    RuleMark(x: .value("Zeit", active.date)).foregroundStyle(.secondary.opacity(0.5)).lineStyle(StrokeStyle(lineWidth: 1))
                    PointMark(x: .value("Zeit", active.date), y: .value("Mittelwert", active.avg)).foregroundStyle(d21Accent).symbolSize(70)
                }
            }
            .chartYScale(domain: domain)
            .chartYAxis { AxisMarks(position: .trailing, values: .automatic(desiredCount: 4)) { _ in AxisGridLine().foregroundStyle(.quaternary); AxisValueLabel() } }
            .chartXAxis {
                if week { AxisMarks(values: .stride(by: .day)) { _ in AxisGridLine().foregroundStyle(.quaternary); AxisValueLabel(format: .dateTime.weekday(.abbreviated)) } }
                else { AxisMarks(values: .stride(by: .hour, count: 6)) { _ in AxisGridLine().foregroundStyle(.quaternary); AxisValueLabel(format: .dateTime.hour().minute()) } }
            }
            .chartXSelection(value: $picked)
            .frame(height: 170)
            .accessibilityLabel(week ? "Verlauf der letzten 7 Tage" : "Verlauf der letzten 24 Stunden")
            HStack(spacing: 14) {
                Label { Text("Mittelwert") } icon: { Capsule().fill(d21Accent).frame(width: 16, height: 3) }
                if let band { Label { Text(band) } icon: { RoundedRectangle(cornerRadius: 3).fill(d21Accent.opacity(0.2)).frame(width: 16, height: 10) } }
            }.font(.caption2).foregroundStyle(.secondary)
        }
    }
}

// MARK: - Ein Raum

/// Aktuelle Werte, Verlauf (24 Stunden oder 7 Tage) und alle Sensoren eines Raums.
struct RoomClimateSheet: View {
    let building: Building
    @ObservedObject var account: AccountModel
    let roomID: String
    @State var metric: TelemetryMetric = .temperature
    var initial: LiveClimate? = nil
    /// Öffnet die Raumkarte; nil blendet die Schaltfläche aus.
    var openRoom: (() -> Void)? = nil
    @Environment(\.dismiss) private var dismiss
    @State private var loaded: LiveClimate?
    @State private var history: ClimateHistory?
    @State private var historyFailed = false
    @State private var problem: String?
    @State private var hours = 24

    private var data: LiveClimate? { loaded ?? initial }
    private var room: LiveClimate.Room? { data?.rooms.first { $0.id == roomID } }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    if let problem { Label(problem, systemImage: "exclamationmark.icloud").font(.footnote).foregroundStyle(.orange) }
                    if let room { content(room) }
                    else if data != nil { Text("Für diesen Raum liegt noch kein Messwert vor.").foregroundStyle(.secondary) }
                    else if problem == nil { ProgressView().frame(maxWidth: .infinity).padding(40) }
                }.padding(16)
            }
            .background(Color(uiColor: .systemGroupedBackground))
            .navigationTitle(room?.title ?? tr("Raum")).navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Fertig") { dismiss() } } }
            .refreshable { await load(); await loadHistory() }
        }
        .presentationDetents([.medium, .large])
        .task { while !Task.isCancelled { await load(); do { try await Task.sleep(for: .seconds(60)) } catch { return } } }
        .task(id: hours) { history = nil; historyFailed = false; await loadHistory() }
    }

    @ViewBuilder private func content(_ room: LiveClimate.Room) -> some View {
        let shown = room.value(metric)?.metric ?? room.values.first?.metric ?? metric
        let limits = data?.thresholds[shown.rawValue]
        if room.values.isEmpty && room.heating == nil { Text("Für diesen Raum liegt noch kein Messwert vor.").foregroundStyle(.secondary) }
        LazyVGrid(columns: [GridItem(.adaptive(minimum: 140), spacing: 10)], spacing: 10) {
            ForEach(room.values, id: \.metric) { value in
                let state = ClimateState(value, data?.thresholds[value.metric.rawValue])
                Button { metric = value.metric } label: {
                    VStack(alignment: .leading, spacing: 4) {
                        Label(LocalizedStringKey(value.metric.title), systemImage: value.metric.symbol).font(.caption).foregroundStyle(.secondary)
                        Text(climateText(value.value, value.metric)).font(.system(.title, design: .rounded, weight: .bold)).monospacedDigit().lineLimit(1).minimumScaleFactor(0.7)
                        Label(state.title(value.metric), systemImage: state.symbol(value.metric)).font(.caption.weight(.semibold)).foregroundStyle(stateColor(state))
                        if let date = climateTime(value.measured_at) { Text(date.formatted(.relative(presentation: .named))).font(.caption2).foregroundStyle(.secondary) }
                    }
                    .padding(14).frame(maxWidth: .infinity, alignment: .leading).d21Card(cornerRadius: 18)
                    .overlay { if room.values.count > 1, value.metric == shown { RoundedRectangle(cornerRadius: 18, style: .continuous).strokeBorder(d21Accent, lineWidth: 2) } }
                }.buttonStyle(.plain).allowsHitTesting(room.values.count > 1).accessibilityElement(children: .combine)
            }
        }
        if let heating = room.heating {
            VStack(alignment: .leading, spacing: 8) {
                Label("Heizungsbewertung", systemImage: "thermometer.medium").font(.headline)
                LabeledContent("Solltemperatur", value: climateText(heating.target_c, .temperature))
                LabeledContent("Isttemperatur", value: climateText(heating.actual_c, .temperature))
                if heating.check_balancing {
                    Text("Hydraulischen Abgleich prüfen").font(.subheadline.weight(.semibold)).foregroundStyle(.orange)
                    Text("\(climateText(heating.difference_c, .temperature)) unter Soll").font(.subheadline.weight(.semibold))
                    Text("Seit mindestens zwei Stunden bleibt die Temperatur unter Soll und steigt kaum. Lass den hydraulischen Abgleich durch einen Fachbetrieb prüfen.")
                        .font(.subheadline).foregroundStyle(.secondary)
                }
                Text("Vilisto · Messung am Thermostat").font(.caption).foregroundStyle(.secondary)
                if let date = climateTime(heating.measured_at) {
                    Text(date.formatted(date: .abbreviated, time: .shortened)).font(.caption).foregroundStyle(.secondary)
                }
            }.padding(16).frame(maxWidth: .infinity, alignment: .leading).d21Card()
        }
        VStack(alignment: .leading, spacing: 12) {
            Picker("Zeitraum", selection: $hours) { Text("24 Stunden").tag(24); Text("7 Tage").tag(168) }.pickerStyle(.segmented)
            if let points = history?.series[shown.rawValue], points.count > 1 {
                let several = points.contains { $0.count > 1 }
                ClimateTrendChart(points: points, metric: shown, limits: limits, week: hours == 168, band: several ? tr("Spanne der Sensoren") : nil)
            } else if historyFailed {
                Text("Der Verlauf konnte nicht geladen werden.").font(.subheadline).foregroundStyle(.secondary)
            } else if history != nil {
                Text("Für diesen Zeitraum gibt es noch zu wenige Werte.").font(.subheadline).foregroundStyle(.secondary)
            } else { ProgressView().frame(maxWidth: .infinity, minHeight: 170) }
        }.padding(16).d21Card()
        if !room.sensors.isEmpty {
            VStack(alignment: .leading, spacing: 10) {
                Text("Sensoren in diesem Raum").font(.headline)
                ForEach(room.sensors) { sensor in
                    HStack(alignment: .firstTextBaseline) {
                        VStack(alignment: .leading, spacing: 1) {
                            Text(sensor.name).font(.subheadline).lineLimit(1)
                            HStack(spacing: 4) {
                                Text(providerName(sensor.provider))
                                if let date = sensor.measured_at.flatMap(climateTime) { Text("· \(date.formatted(.relative(presentation: .named)))") }
                                if sensor.stale { Image(systemName: "clock.badge.exclamationmark").foregroundStyle(.orange).accessibilityLabel("Veraltet") }
                            }.font(.caption).foregroundStyle(.secondary)
                        }
                        Spacer()
                        Text(sensor.value.map { climateText($0, sensor.metric) } ?? "–").font(.subheadline.weight(.semibold)).monospacedDigit()
                    }
                }
                if room.sensors.count > 1 { Text("Oben steht der zuletzt gemessene Wert, wie auf der Raumkarte. Der Verlauf zeigt den Mittelwert der Sensoren.").font(.caption).foregroundStyle(.secondary) }
            }.padding(16).frame(maxWidth: .infinity, alignment: .leading).d21Card()
        }
        if let openRoom {
            Button(action: openRoom) { Label("Raumkarte öffnen", systemImage: "door.left.hand.open").frame(maxWidth: .infinity) }
                .buttonStyle(.bordered).controlSize(.large)
        }
    }
    private func load() async {
        do { loaded = try await account.request("buildings/\(building.id)/telemetry/live"); problem = nil }
        catch { if !Task.isCancelled { problem = error.localizedDescription } }
    }
    private func loadHistory() async {
        let period = hours
        var room = CharacterSet.urlQueryAllowed; room.remove(charactersIn: "&+=")
        let id = roomID.addingPercentEncoding(withAllowedCharacters: room) ?? roomID
        do {
            let value: ClimateHistory = try await account.request("buildings/\(building.id)/telemetry/history?hours=\(period)&room=\(id)")
            if period == hours { history = value; historyFailed = false }
        } catch { if !Task.isCancelled, period == hours, history == nil { historyFailed = true } }
    }
}

// MARK: - Karte auf der Startseite des Gebäudes

/// Kurzfassung im Gebäude-Start; öffnet das ganze Dashboard.
struct LiveClimateCard: View {
    let data: LiveClimate
    let open: () -> Void
    var body: some View {
        if let metric = data.metrics.first {
            let summary = ClimateSummary(data, metric)
            Button(action: open) {
                VStack(alignment: .leading, spacing: 12) {
                    HStack {
                        Label("Raumklima live", systemImage: "thermometer.medium").font(.subheadline.weight(.semibold))
                        Spacer()
                        Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(.tertiary)
                    }
                    HStack(alignment: .firstTextBaseline, spacing: 10) {
                        Text(summary.average.map { "Ø " + climateText($0, metric) } ?? "–").font(.system(.title, design: .rounded, weight: .bold)).monospacedDigit()
                        if let range = summary.range { Text("\(climateText(range.0, metric)) – \(climateText(range.1, metric))").font(.caption).foregroundStyle(.secondary).monospacedDigit() }
                    }
                    // Jeder Raum ein Kästchen, von kühl nach warm sortiert.
                    let cells = summary.fresh.sorted { $0.value.value < $1.value.value }
                    if cells.count > 1 {
                        HStack(spacing: 1) {
                            ForEach(cells) { Rectangle().fill(ClimateTint.color($0.value.value, summary.limits)) }
                        }.frame(height: 16).clipShape(RoundedRectangle(cornerRadius: 5)).accessibilityHidden(true)
                    }
                    HStack(spacing: 14) {
                        ForEach([ClimateState.low, .high, .stale]) { state in
                            if summary.count(state) > 0 {
                                Label("\(summary.count(state)) \(state.title(metric))", systemImage: state.symbol(metric)).foregroundStyle(stateColor(state))
                            }
                        }
                        if summary.outliers.isEmpty, summary.count(.stale) == 0 { Label("Alle Räume im Bereich", systemImage: "checkmark.circle").foregroundStyle(d21Accent) }
                    }.font(.caption.weight(.semibold)).lineLimit(1).minimumScaleFactor(0.7)
                    Text("\(summary.fresh.count) von \(data.rooms.count) Räumen aktuell").font(.caption).foregroundStyle(.secondary)
                }.padding(18).frame(maxWidth: .infinity, alignment: .leading).d21Card()
            }.buttonStyle(BuildingTileButtonStyle()).foregroundStyle(.primary).accessibilityElement(children: .combine)
        }
    }
}
