import SwiftUI
import WidgetKit

/*
 * The iOS home-screen widget.
 *
 * Every colour, size, weight and gap below is copied from src/widget/TogethrWidget.tsx, which
 * draws the Android one, so the two read as the same object on two different phones. Where the
 * platforms genuinely differ — a widget family instead of a pixel size, a tap target instead of a
 * clickAction — the behaviour is matched rather than the mechanism.
 */

// MARK: - Palette, from TogethrWidget.tsx

private let GOLD   = Color(hex: 0xE5C185)
private let SILVER = Color(hex: 0xB7C1CC)
private let TEXT   = Color(hex: 0xF3EEE6)
private let MUTED  = Color(hex: 0x8F8B84)
private let CARD   = Color(hex: 0x121214)
private let INSET  = Color(hex: 0x1C1C20)
private let EMPTY  = Color(hex: 0x2E2E34)
private let RULE   = Color(hex: 0x232329)

extension Color {
  init(hex: UInt32) {
    self.init(
      .sRGB,
      red: Double((hex >> 16) & 0xFF) / 255,
      green: Double((hex >> 8) & 0xFF) / 255,
      blue: Double(hex & 0xFF) / 255,
      opacity: 1
    )
  }

  /** Member colours arrive from Firestore as "#RRGGBB" strings. */
  init(css: String, fallback: Color) {
    var s = css.trimmingCharacters(in: .whitespacesAndNewlines)
    if s.hasPrefix("#") { s.removeFirst() }
    guard s.count == 6, let v = UInt32(s, radix: 16) else { self = fallback; return }
    self.init(hex: v)
  }
}

// MARK: - Pieces

/** One filled or hollow dot. Android: Dot(). */
private struct Dot: View {
  let on: Bool
  let color: Color
  var size: CGFloat = 8

  var body: some View {
    Circle()
      .fill(on ? color : EMPTY)
      .frame(width: size, height: size)
  }
}

/** A pip per habit: filled when finished, inset when started, hollow when untouched. */
private struct Pips: View {
  let rows: [SnapHabit]
  let mine: Bool
  let color: Color
  var max: Int = 6

  private var list: [SnapHabit] {
    Array(rows.filter { mine ? $0.mineRequired : $0.theirsRequired }.prefix(max))
  }

  var body: some View {
    if list.isEmpty {
      Text("—").font(.system(size: 11)).foregroundColor(MUTED)
    } else {
      HStack(spacing: 5) {
        ForEach(list) { r in
          let done = mine ? r.mineDone : r.theirsDone
          let started = mine ? r.mineStarted : r.theirsStarted
          Circle()
            .fill(done ? color : (started ? INSET : EMPTY))
            .frame(width: 9, height: 9)
        }
      }
    }
  }
}

/** "3 DAYS TOGETHER" on one line, as on Android. */
private struct Streak: View {
  let snap: Snapshot?
  let accent: Color

  var body: some View {
    HStack(alignment: .center, spacing: 8) {
      Text(snap.map { String($0.streak) } ?? "–")
        .font(.system(size: 26, weight: .light))
        .foregroundColor(accent)
      Text(snap?.streak == 1 ? "DAY TOGETHER" : "DAYS TOGETHER")
        .font(.system(size: 9))
        .tracking(1.4)
        .foregroundColor(MUTED)
        .lineLimit(1)
    }
  }
}

/** The pill. On iOS a widget cannot run code, so it deep-links into the app, which sends the nudge. */
private struct NudgePill: View {
  let label: String

  var body: some View {
    Link(destination: URL(string: "togethr://nudge")!) {
      Text(label)
        .font(.system(size: 10))
        .tracking(1.4)
        .foregroundColor(GOLD)
        .lineLimit(1)
        .padding(.horizontal, 12)
        .padding(.vertical, 6)
        .background(Capsule().fill(INSET))
    }
  }
}

private struct Rule: View {
  var body: some View {
    Rectangle()
      .fill(RULE)
      .frame(height: 1)
      .padding(.top, 9)
      .padding(.bottom, 8)
  }
}

/** One habit: your dot, the name, a count when it is counted, their dot. */
private struct HabitLine: View {
  let h: SnapHabit
  let snap: Snapshot

  var body: some View {
    HStack(spacing: 0) {
      Dot(on: h.mineRequired && h.mineDone, color: Color(css: snap.myColor, fallback: GOLD))
      Text(h.title)
        .font(.system(size: 12))
        .foregroundColor(TEXT)
        .lineLimit(1)
        .padding(.leading, 8)
        .padding(.trailing, 8)
      Spacer(minLength: 0)
      if h.kind == "count" {
        Text("\(Int(h.mine))/\(Int(h.target))")
          .font(.system(size: 10))
          .foregroundColor(MUTED)
          .lineLimit(1)
          .padding(.trailing, 8)
      }
      Dot(on: h.theirsRequired && h.theirsDone, color: Color(css: snap.partnerColor, fallback: SILVER))
    }
    .padding(.bottom, 6)
  }
}

/** The card itself: same fill, same radius, same padding, content packed from the top. */
private struct Shell<Content: View>: View {
  @ViewBuilder var content: Content

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      content
      Spacer(minLength: 0)
    }
    .padding(.horizontal, 12)
    .padding(.vertical, 11)
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    .background(CARD)
    .widgetURL(URL(string: "togethr://open"))
  }
}

// MARK: - The widget body

struct TogethrWidgetView: View {
  @Environment(\.widgetFamily) private var family
  let snap: Snapshot?

  /** systemSmall matches Android's small layout; everything wider shows the full one. */
  private var isSmall: Bool { family == .systemSmall }

  /** How many habit lines fit, matching capacity() on Android. */
  private var capacity: Int { family == .systemLarge ? 5 : 3 }

  private var accent: Color { (snap?.atRest ?? false) ? SILVER : GOLD }

  var body: some View {
    guard let snap else {
      return AnyView(
        Shell {
          Text("TOGETHR")
            .font(.system(size: 10))
            .tracking(3)
            .foregroundColor(accent)
          Text("Open the app to connect with your partner")
            .font(.system(size: 12))
            .foregroundColor(MUTED)
            .lineLimit(3)
            .padding(.top, 8)
        }
      )
    }

    if snap.partnerName == nil {
      return AnyView(
        Shell {
          Streak(snap: snap, accent: accent)
          Rule()
          HStack {
            Pips(rows: snap.habits, mine: true, color: Color(css: snap.myColor, fallback: GOLD))
            Spacer(minLength: 0)
            Text("\(snap.myDone)/\(snap.myTotal)")
              .font(.system(size: 11))
              .foregroundColor(MUTED)
          }
          Text(snap.code.isEmpty
               ? "Waiting for your partner"
               : "Waiting for your partner \u{00B7} \(snap.code)")
            .font(.system(size: 11))
            .foregroundColor(MUTED)
            .lineLimit(1)
            .padding(.top, 8)
        }
      )
    }

    if snap.stale {
      return AnyView(
        Shell {
          Streak(snap: snap, accent: accent)
          Rule()
          Text("A new day. Open Togethr.")
            .font(.system(size: 12))
            .foregroundColor(TEXT)
            .lineLimit(2)
        }
      )
    }

    if isSmall {
      return AnyView(
        Shell {
          Streak(snap: snap, accent: accent)
          Rule()
          HStack(spacing: 8) {
            Dot(on: snap.myDone >= snap.myTotal, color: Color(css: snap.myColor, fallback: GOLD), size: 7)
            Pips(rows: snap.habits, mine: true, color: Color(css: snap.myColor, fallback: GOLD), max: 5)
            Spacer(minLength: 0)
          }
          .padding(.bottom, 6)
          HStack(spacing: 8) {
            Dot(on: snap.partnerDone >= snap.partnerTotal, color: Color(css: snap.partnerColor, fallback: SILVER), size: 7)
            Pips(rows: snap.habits, mine: false, color: Color(css: snap.partnerColor, fallback: SILVER), max: 5)
            Spacer(minLength: 0)
          }
        }
      )
    }

    let rows = Array(snap.habits.prefix(capacity))
    let hidden = snap.habits.count - rows.count
    let behind = snap.partnerDone < snap.partnerTotal

    return AnyView(
      Shell {
        HStack {
          Streak(snap: snap, accent: accent)
          Spacer(minLength: 0)
          NudgePill(label: behind ? "NUDGE" : "PULSE")
        }
        Rule()
        ForEach(rows) { h in
          HabitLine(h: h, snap: snap)
        }
        HStack {
          Text(snapshotStatus(snap))
            .font(.system(size: 10))
            .foregroundColor(accent)
            .lineLimit(1)
          Spacer(minLength: 0)
          Text(hidden > 0
               ? "+\(hidden) more"
               : "\(snap.myDone)/\(snap.myTotal) \u{00B7} \(snap.partnerDone)/\(snap.partnerTotal)")
            .font(.system(size: 10))
            .foregroundColor(MUTED)
            .lineLimit(1)
        }
        .padding(.top, 2)
      }
    )
  }
}

// MARK: - Timeline

struct Entry: TimelineEntry {
  let date: Date
  let snap: Snapshot?
}

struct Provider: TimelineProvider {
  func placeholder(in context: Context) -> Entry {
    Entry(date: Date(), snap: nil)
  }

  func getSnapshot(in context: Context, completion: @escaping (Entry) -> Void) {
    completion(Entry(date: Date(), snap: Snapshot.load()))
  }

  /*
   * The app reloads the timeline itself on every change, so this only has to cover the case where
   * the app never runs: one entry now, and another just after midnight so a finished day turns
   * over to "A new day" without being opened.
   */
  func getTimeline(in context: Context, completion: @escaping (Timeline<Entry>) -> Void) {
    let now = Date()
    let midnight = Calendar.current.nextDate(
      after: now,
      matching: DateComponents(hour: 0, minute: 1),
      matchingPolicy: .nextTime
    ) ?? now.addingTimeInterval(3600)

    let entries = [Entry(date: now, snap: Snapshot.load()), Entry(date: midnight, snap: Snapshot.load())]
    completion(Timeline(entries: entries, policy: .after(midnight)))
  }
}

@main
struct TogethrWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "TogethrWidget", provider: Provider()) { entry in
      if #available(iOS 17.0, *) {
        TogethrWidgetView(snap: entry.snap)
          .containerBackground(CARD, for: .widget)
      } else {
        TogethrWidgetView(snap: entry.snap)
      }
    }
    .configurationDisplayName("Togethr")
    .description("Your streak and what you both finished today.")
    .supportedFamilies([.systemSmall, .systemMedium, .systemLarge])
    .contentMarginsDisabled()
  }
}
