// nowa helper: reads and changes events in the Mac's Calendar, and answers in JSON.
// It changes an event only when its full ID matches, and only that one date of a repeating event.
//
// It is an app, not a plain command-line tool, so macOS gives nowa its own calendar
// permission. A plain tool inherits the terminal's permission, and terminals that do not
// declare calendar access (VS Code, for example) are refused without any prompt.
//
//   --out <file>                 where to write the JSON (required)
//   --status                     report the permission only; never prompts
//   --from <epoch> --to <epoch>  also return the events in this range
//   --create --in <file>         add the event described in the JSON file
//   --update <id> --in <file>    change the fields given in the JSON file
//   --delete <id>                delete the event
import AppKit
import EventKit

struct CalendarOut: Encodable {
    let id: String
    let title: String
    let account: String
}

/// Fields left out stay as they are; an empty string clears a text field.
struct EventIn: Decodable {
    var title: String?
    var location: String?
    var notes: String?
    var calendarId: String?
    var allDay: Bool?
    /// Epoch seconds for timed events
    var start: Double?
    var end: Double?
    /// yyyy-MM-dd for all-day events; endDate is exclusive
    var startDate: String?
    var endDate: String?
}

struct EventOut: Encodable {
    let id: String
    let title: String
    let allDay: Bool
    /// Epoch seconds for timed events
    let start: Double
    let end: Double
    /// yyyy-MM-dd for all-day events; endDate is exclusive
    let startDate: String?
    let endDate: String?
    let calendarId: String
    let location: String?
    let notes: String?
    let url: String?
    let attendees: [String]
    let repeats: Bool
}

struct Output: Encodable {
    var permission: String
    var error: String?
    /// Why a change was refused: not-found, read-only, not-organizer, no-calendar or failed
    var code: String?
    var calendars: [CalendarOut] = []
    var events: [EventOut] = []
}

func option(_ name: String) -> String? {
    let args = CommandLine.arguments
    guard let i = args.firstIndex(of: name), i + 1 < args.count else { return nil }
    return args[i + 1]
}

guard let outPath = option("--out") else {
    FileHandle.standardError.write(Data("nowa helper is started by the nowa command.\n".utf8))
    exit(64)
}

func permission() -> String {
    switch EKEventStore.authorizationStatus(for: .event) {
    case .notDetermined: return "not-asked"
    case .fullAccess: return "allowed"
    case .writeOnly: return "write-only"
    case .restricted: return "restricted"
    default: return "denied"
    }
}

func finish(_ output: Output) -> Never {
    do {
        // Atomic: nowa polls for this file and must never see half of it
        try JSONEncoder().encode(output).write(to: URL(fileURLWithPath: outPath), options: .atomic)
        exit(0)
    } catch {
        exit(1)
    }
}

let dayFormat = DateFormatter()
dayFormat.locale = Locale(identifier: "en_US_POSIX")
dayFormat.calendar = Calendar(identifier: .gregorian)
dayFormat.dateFormat = "yyyy-MM-dd"

let stampFormat = DateFormatter()
stampFormat.locale = Locale(identifier: "en_US_POSIX")
stampFormat.calendar = Calendar(identifier: .gregorian)
stampFormat.timeZone = TimeZone(identifier: "UTC")
stampFormat.dateFormat = "yyyyMMdd'T'HHmmss'Z'"

let dayStampFormat = DateFormatter()
dayStampFormat.locale = Locale(identifier: "en_US_POSIX")
dayStampFormat.calendar = Calendar(identifier: .gregorian)
dayStampFormat.dateFormat = "yyyyMMdd"

func repeats(_ event: EKEvent) -> Bool {
    event.hasRecurrenceRules || event.isDetached
}

func eventId(_ event: EKEvent) -> String {
    guard repeats(event) else { return event.calendarItemIdentifier }
    // Every occurrence shares one identifier, so add its date
    let date: Date = event.occurrenceDate ?? event.startDate
    return event.calendarItemIdentifier + "_" + (event.isAllDay ? dayStampFormat : stampFormat).string(from: date)
}

func describe(_ event: EKEvent) -> EventOut {
    let calendar = Calendar(identifier: .gregorian)

    var startDate: String?
    var endDate: String?
    if event.isAllDay {
        // EventKit ends all-day events at 23:59:59 on the last day
        let last = max(event.startDate, event.endDate.addingTimeInterval(-1))
        let next = calendar.date(byAdding: .day, value: 1, to: calendar.startOfDay(for: last))!
        startDate = dayFormat.string(from: event.startDate)
        endDate = dayFormat.string(from: next)
    }

    let emails = (event.attendees ?? []).compactMap { person -> String? in
        let link = person.url.absoluteString
        guard link.lowercased().hasPrefix("mailto:") else { return nil }
        let address = String(link.dropFirst("mailto:".count))
        return address.removingPercentEncoding ?? address
    }

    return EventOut(
        id: eventId(event),
        title: event.title ?? "",
        allDay: event.isAllDay,
        start: event.startDate.timeIntervalSince1970,
        end: event.endDate.timeIntervalSince1970,
        startDate: startDate,
        endDate: endDate,
        calendarId: event.calendar?.calendarIdentifier ?? "",
        location: event.location,
        notes: event.notes,
        url: event.url?.absoluteString,
        attendees: emails,
        repeats: repeats(event)
    )
}

func refuse(_ code: String, _ message: String) -> Never {
    finish(Output(permission: "allowed", error: message, code: code))
}

/// Finds the one event with exactly this ID.
func findEvent(_ id: String) -> EKEvent {
    let parts = id.split(separator: "_", maxSplits: 1).map(String.init)
    var found: [EKEvent] = []
    if let item = store.calendarItem(withIdentifier: parts[0]) as? EKEvent { found.append(item) }
    if parts.count == 2, let date = stampFormat.date(from: parts[1]) ?? dayStampFormat.date(from: parts[1]) {
        let range = store.predicateForEvents(
            withStart: date.addingTimeInterval(-86_400),
            end: date.addingTimeInterval(2 * 86_400),
            calendars: nil
        )
        found += store.events(matching: range)
    }
    guard let event = found.first(where: { eventId($0) == id }) else {
        refuse("not-found", "The event was not found.")
    }
    return event
}

func requireWritable(_ calendar: EKCalendar?) {
    guard let calendar, calendar.allowsContentModifications else {
        refuse("read-only", "The calendar \"\(calendar?.title ?? "")\" is read-only.")
    }
}

func readInput() -> EventIn {
    guard let path = option("--in"),
          let data = FileManager.default.contents(atPath: path),
          let input = try? JSONDecoder().decode(EventIn.self, from: data) else {
        refuse("failed", "The event details could not be read.")
    }
    return input
}

func apply(_ input: EventIn, to event: EKEvent) {
    if let title = input.title { event.title = title }
    if let location = input.location { event.location = location.isEmpty ? nil : location }
    if let notes = input.notes { event.notes = notes.isEmpty ? nil : notes }

    if input.allDay == true {
        guard let first = input.startDate.flatMap(dayFormat.date), let next = input.endDate.flatMap(dayFormat.date), next > first else {
            refuse("failed", "The dates are not valid.")
        }
        event.isAllDay = true
        event.startDate = first
        // EventKit wants the last day itself, not the day after
        event.endDate = next.addingTimeInterval(-1)
    } else if let start = input.start, let end = input.end {
        guard end >= start else { refuse("failed", "The event ends before it starts.") }
        if event.isAllDay || event.timeZone == nil { event.timeZone = .current }
        event.isAllDay = false
        event.startDate = Date(timeIntervalSince1970: start)
        event.endDate = Date(timeIntervalSince1970: end)
    }
}

/// Runs the requested change, if any. Returns the saved event.
func change() -> [EventOut]? {
    do {
        if CommandLine.arguments.contains("--create") {
            let input = readInput()
            let event = EKEvent(eventStore: store)
            let target = input.calendarId.map { store.calendar(withIdentifier: $0) } ?? store.defaultCalendarForNewEvents
            guard let target else { refuse("no-calendar", "There is no calendar to add the event to.") }
            requireWritable(target)
            event.calendar = target
            apply(input, to: event)
            try store.save(event, span: .thisEvent, commit: true)
            return [describe(event)]
        }
        if let id = option("--update") {
            let input = readInput()
            let event = findEvent(id)
            requireWritable(event.calendar)
            if event.hasAttendees, let organizer = event.organizer, !organizer.isCurrentUser {
                refuse("not-organizer", "Only the organizer can change this event.")
            }
            apply(input, to: event)
            try store.save(event, span: .thisEvent, commit: true)
            return [describe(event)]
        }
        if let id = option("--delete") {
            let event = findEvent(id)
            requireWritable(event.calendar)
            try store.remove(event, span: .thisEvent, commit: true)
            return []
        }
    } catch {
        refuse("failed", error.localizedDescription)
    }
    return nil
}

if CommandLine.arguments.contains("--status") {
    finish(Output(permission: permission()))
}

let app = NSApplication.shared
app.setActivationPolicy(.accessory)
let store = EKEventStore()

if permission() == "not-asked" {
    // Tells nowa that the macOS prompt is open, so it waits for the answer
    FileManager.default.createFile(atPath: outPath + ".waiting", contents: nil)
}

func answer() -> Never {
    var output = Output(permission: "allowed")
    let changed = change()
    output.calendars = store.calendars(for: .event).map {
        CalendarOut(id: $0.calendarIdentifier, title: $0.title, account: $0.source?.title ?? "")
    }
    if let changed {
        output.events = changed
    } else if let from = option("--from").flatMap(Double.init), let to = option("--to").flatMap(Double.init) {
        let range = store.predicateForEvents(
            withStart: Date(timeIntervalSince1970: from),
            end: Date(timeIntervalSince1970: to),
            calendars: nil
        )
        output.events = store.events(matching: range).filter { $0.status != .canceled }.map { describe($0) }
    }
    finish(output)
}

store.requestFullAccessToEvents { granted, error in
    let message = error?.localizedDescription
    DispatchQueue.main.async {
        guard granted else { finish(Output(permission: permission(), error: message)) }
        answer()
    }
}

DispatchQueue.main.asyncAfter(deadline: .now() + 120) {
    finish(Output(permission: permission(), error: "No answer to the macOS calendar prompt."))
}
app.run()
