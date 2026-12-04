import Foundation

/**
 * The summary the app writes into the shared App Group, mirroring src/domain/snapshot.ts.
 * Every field is optional-tolerant: a widget that fails to decode shows the empty state, it
 * never crashes the home screen.
 */
struct SnapHabit: Codable, Identifiable {
  let id: String
  let title: String
  let kind: String
  let target: Double
  let mine: Double
  let theirs: Double
  let mineRequired: Bool
  let theirsRequired: Bool

  var mineDone: Bool { mine >= target }
  var theirsDone: Bool { theirs >= target }
  var mineStarted: Bool { mine > 0 }
  var theirsStarted: Bool { theirs > 0 }
}

struct Snapshot: Codable {
  let date: String
  let streak: Int
  let myName: String
  let partnerName: String?
  let myColor: String
  let partnerColor: String
  let code: String
  let total: Int
  let myTotal: Int
  let partnerTotal: Int
  let myDone: Int
  let partnerDone: Int
  let atRest: Bool
  let habits: [SnapHabit]

  /** True once the snapshot describes a day that has already passed. */
  var stale: Bool { date != Snapshot.today() }

  static func today() -> String {
    let f = DateFormatter()
    f.calendar = Calendar(identifier: .gregorian)
    f.locale = Locale(identifier: "en_US_POSIX")
    f.dateFormat = "yyyy-MM-dd"
    return f.string(from: Date())
  }

  /** Reads what the app last wrote. Returns nil when nothing has been written yet. */
  static func load() -> Snapshot? {
    guard
      let defaults = UserDefaults(suiteName: "group.com.togethr.app"),
      let raw = defaults.string(forKey: "togethr.widget.v1"),
      let data = raw.data(using: .utf8)
    else { return nil }
    return try? JSONDecoder().decode(Snapshot.self, from: data)
  }
}

/** Mirrors snapshotStatus() in src/domain/snapshot.ts word for word, so both widgets read alike. */
func snapshotStatus(_ s: Snapshot) -> String {
  guard let partner = s.partnerName else {
    return s.code.isEmpty ? "Waiting for your partner" : "Waiting for your partner \u{00B7} code \(s.code)"
  }
  if s.total == 0 { return "Nothing due today" }
  let mineLeft = s.myTotal - s.myDone
  let theirsLeft = s.partnerTotal - s.partnerDone
  if mineLeft == 0 && theirsLeft == 0 { return "Day secured" }
  if mineLeft == 0 { return "Waiting for \(partner)" }
  if theirsLeft == 0 { return "\(partner) is done \u{00B7} your turn" }
  return "\(mineLeft) left for you \u{00B7} \(theirsLeft) for \(partner)"
}
