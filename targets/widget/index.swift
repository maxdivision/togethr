import SwiftUI
import WidgetKit

/*
 * The iOS home-screen widget.
 *
 * Drawn to the same design as the Android one in src/widget/TogethrWidget.tsx: the flame and the
 * streak on the top line, one split ring per shared habit — your half on the left, theirs on the
 * right — personal habits in their own pills, and a right column with your partner's side of the
 * day and the only button on the card. Colours, sizes and gaps are copied across so the two phones
 * show the same object.
 */

// MARK: - Tokens

private let SURFACE    = Color(hex: 0x15171C)
private let PANEL      = Color(hex: 0x22262E)
private let PILLBG     = Color(hex: 0x1E2127)
private let TRACK      = Color(hex: 0x262B33)
private let FLAME      = Color(hex: 0xFFB347)
private let FLAME_DEAD = Color(hex: 0x4A515C)
private let FLAME_BG   = Color(hex: 0x2A2113)
private let TEXT       = Color(hex: 0xF7F8FA)
private let TEXT_DIM   = Color(hex: 0xE6E9EE)
private let LABEL      = Color(hex: 0xB9BFC9)
private let MUTED      = Color(hex: 0x9AA2AE)
private let FAINT      = Color(hex: 0x7D8694)
private let HOLLOW     = Color(hex: 0x4A515C)
private let RING_CORE  = Color(hex: 0x8A93A1)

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

  /** Member colours arrive from Firestore as "#RRGGBB". */
  init(css: String, fallback: Color) {
    var s = css.trimmingCharacters(in: .whitespacesAndNewlines)
    if s.hasPrefix("#") { s.removeFirst() }
    guard s.count == 6, let v = UInt32(s, radix: 16) else { self = fallback; return }
    self.init(hex: v)
  }
}

// MARK: - Pieces

/** The streak flame, grey once a day has been missed. */
private struct Flame: View {
  let alive: Bool

  var body: some View {
    Path { p in
      p.move(to: CGPoint(x: 7.5, y: 1))
      p.addCurve(to: CGPoint(x: 2, y: 10.1), control1: CGPoint(x: 7.5, y: 1), control2: CGPoint(x: 2, y: 5.2))
      p.addCurve(to: CGPoint(x: 7.5, y: 16.5), control1: CGPoint(x: 2, y: 13.4), control2: CGPoint(x: 4.5, y: 16.5))
      p.addCurve(to: CGPoint(x: 13, y: 10.6), control1: CGPoint(x: 10.5, y: 16.5), control2: CGPoint(x: 13, y: 13.9))
      p.addCurve(to: CGPoint(x: 9.8, y: 5.4), control1: CGPoint(x: 13, y: 7), control2: CGPoint(x: 9.8, y: 5.4))
      p.addCurve(to: CGPoint(x: 8.6, y: 9.2), control1: CGPoint(x: 10.2, y: 7.6), control2: CGPoint(x: 9.4, y: 8.8))
      p.addCurve(to: CGPoint(x: 7.5, y: 1), control1: CGPoint(x: 9, y: 7), control2: CGPoint(x: 7.5, y: 1))
      p.closeSubpath()
    }
    .fill(alive ? FLAME : FLAME_DEAD)
    .frame(width: 15, height: 18)
    .scaleEffect(14.0 / 15.0, anchor: .center)
    .frame(width: 14, height: 17)
  }
}

/** One shared habit: the left half of the ring is yours, the right half theirs. */
private struct Ring: View {
  let h: SnapHabit
  let you: Color
  let partner: Color

  private var mineDone: Bool { h.mineRequired && h.mineDone }
  private var theirsDone: Bool { h.theirsRequired && h.theirsDone }

  var body: some View {
    VStack(spacing: 3) {
      ZStack {
        Circle()
          .stroke(TRACK, lineWidth: 4)
          .frame(width: 35, height: 35)

        // Your half sweeps up from the top; a small trim either end leaves the gap the design has.
        Circle()
          .trim(from: 0.02, to: 0.48)
          .stroke(mineDone ? you : TRACK, style: StrokeStyle(lineWidth: 4, lineCap: .round))
          .rotationEffect(.degrees(-90))
          .frame(width: 35, height: 35)

        Circle()
          .trim(from: 0.02, to: 0.48)
          .stroke(theirsDone ? partner : TRACK, style: StrokeStyle(lineWidth: 4, lineCap: .round))
          .rotationEffect(.degrees(90))
          .frame(width: 35, height: 35)

        Circle()
          .fill(mineDone && theirsDone ? TEXT : RING_CORE)
          .frame(width: 6.2, height: 6.2)
      }
      .frame(width: 42, height: 42)

      Text(h.title)
        .font(.system(size: 8.5, weight: .medium))
        .foregroundColor(LABEL)
        .lineLimit(1)
    }
    .frame(width: 46)
  }
}

/** Who is which half of a ring. */
private struct Legend: View {
  let partnerName: String
  let you: Color
  let partner: Color

  private func row(_ c: Color, _ name: String) -> some View {
    HStack(spacing: 4) {
      Circle().fill(c).frame(width: 7, height: 7)
      Text(name)
        .font(.system(size: 9, weight: .semibold))
        .foregroundColor(TEXT_DIM)
        .lineLimit(1)
    }
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 3) {
      row(you, "You")
      row(partner, partnerName)
    }
    .padding(.leading, 4)
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}

/** A personal habit, whose it is and whether it is closed. */
private struct PersonalPill: View {
  let h: SnapHabit
  let you: Color
  let partner: Color

  private var mine: Bool { h.mineRequired }
  private var done: Bool { mine ? h.mineDone : h.theirsDone }

  var body: some View {
    HStack(spacing: 5) {
      Circle().fill(mine ? you : partner).frame(width: 7, height: 7)
      Text(h.title)
        .font(.system(size: 10, weight: .semibold))
        .foregroundColor(TEXT_DIM)
        .lineLimit(1)
      Spacer(minLength: 0)
      if done {
        Image(systemName: "checkmark")
          .font(.system(size: 9, weight: .bold))
          .foregroundColor(mine ? you : partner)
      } else {
        Circle()
          .strokeBorder(HOLLOW, lineWidth: 1.6)
          .frame(width: 11, height: 11)
      }
    }
    .padding(.horizontal, 8)
    .padding(.vertical, 5)
    .background(RoundedRectangle(cornerRadius: 16, style: .continuous).fill(PILLBG))
  }
}

/** The top line: flame, streak, and what today still owes. */
private struct Header: View {
  let snap: Snapshot
  let left: Int

  var body: some View {
    HStack(spacing: 5) {
      Flame(alive: !snap.atRest)
      Text(String(snap.streak))
        .font(.system(size: 18, weight: .bold))
        .foregroundColor(TEXT)
      Text("DAY STREAK")
        .font(.system(size: 9, weight: .semibold))
        .tracking(0.6)
        .foregroundColor(MUTED)
        .lineLimit(1)
      Spacer(minLength: 0)
      Text(left > 0 ? "\(left) left" : "done")
        .font(.system(size: 9, weight: .semibold))
        .foregroundColor(FLAME)
        .padding(.horizontal, 7)
        .padding(.vertical, 3)
        .background(Capsule().fill(FLAME_BG))
    }
    .frame(height: 24)
  }
}

/** The right column: your partner's side of today, and the only button on the card. */
private struct Side: View {
  let snap: Snapshot
  let you: Color

  private var behind: Bool { snap.partnerDone < snap.partnerTotal }

  var body: some View {
    VStack(spacing: 7) {
      VStack(alignment: .leading, spacing: 0) {
        Text((snap.partnerName ?? "Partner").uppercased())
          .font(.system(size: 8, weight: .semibold))
          .tracking(0.6)
          .foregroundColor(FAINT)
          .lineLimit(1)
        Spacer(minLength: 0)
        Text("\(snap.partnerDone)/\(snap.partnerTotal)")
          .font(.system(size: 17, weight: .bold))
          .foregroundColor(TEXT)
        Spacer(minLength: 0)
        Text(behind ? "still going" : "done today")
          .font(.system(size: 9, weight: .semibold))
          .foregroundColor(TEXT_DIM)
          .lineLimit(1)
      }
      .padding(7)
      .frame(width: 84, height: 76, alignment: .leading)
      .background(RoundedRectangle(cornerRadius: 20, style: .continuous).fill(PANEL))

      // A widget view runs no code, so the pill opens the app and the app sends the pulse.
      Link(destination: URL(string: "togethr://nudge")!) {
        Text(behind ? "Nudge" : "Pulse")
          .font(.system(size: 12, weight: .bold))
          .foregroundColor(SURFACE)
          .frame(width: 84, height: 40)
          .background(RoundedRectangle(cornerRadius: 20, style: .continuous).fill(you))
      }
    }
    .frame(width: 84)
  }
}

private struct Shell<Content: View>: View {
  @ViewBuilder var content: Content

  var body: some View {
    content
      .padding(12)
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
      .background(SURFACE)
      .widgetURL(URL(string: "togethr://open"))
  }
}

// MARK: - The widget body

struct TogethrWidgetView: View {
  @Environment(\.widgetFamily) private var family
  let snap: Snapshot?

  private var isSmall: Bool { family == .systemSmall }

  var body: some View {
    guard let snap else {
      return AnyView(
        Shell {
          VStack(alignment: .leading, spacing: 8) {
            Text("TOGETHR")
              .font(.system(size: 10, weight: .semibold))
              .tracking(2)
              .foregroundColor(FLAME)
            Text("Open the app to connect with your partner")
              .font(.system(size: 12))
              .foregroundColor(MUTED)
              .lineLimit(3)
          }
          .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        }
      )
    }

    let you = Color(css: snap.myColor, fallback: Color(hex: 0xF4714E))
    let partner = Color(css: snap.partnerColor, fallback: Color(hex: 0x8AA6FF))
    let shared = snap.habits.filter { $0.mineRequired && $0.theirsRequired }
    let personal = snap.habits.filter { !($0.mineRequired && $0.theirsRequired) }
    let left = max(0, snap.myTotal - snap.myDone) + max(0, snap.partnerTotal - snap.partnerDone)

    if snap.partnerName == nil {
      return AnyView(
        Shell {
          VStack(alignment: .leading, spacing: 7) {
            Header(snap: snap, left: left)
            HStack(spacing: 3) {
              ForEach(Array(shared.prefix(3))) { h in Ring(h: h, you: you, partner: partner) }
              Spacer(minLength: 0)
            }
            Text(snap.code.isEmpty ? "Waiting for your partner" : "Share your code \u{00B7} \(snap.code)")
              .font(.system(size: 10, weight: .semibold))
              .foregroundColor(MUTED)
              .lineLimit(1)
            Spacer(minLength: 0)
          }
        }
      )
    }

    if snap.stale {
      return AnyView(
        Shell {
          VStack(alignment: .leading, spacing: 10) {
            Header(snap: snap, left: left)
            Text("A new day. Open Togethr.")
              .font(.system(size: 12))
              .foregroundColor(TEXT)
              .lineLimit(2)
            Spacer(minLength: 0)
          }
        }
      )
    }

    if isSmall {
      return AnyView(
        Shell {
          VStack(alignment: .leading, spacing: 7) {
            Header(snap: snap, left: left)
            HStack(spacing: 3) {
              ForEach(Array(shared.prefix(2))) { h in Ring(h: h, you: you, partner: partner) }
              Spacer(minLength: 0)
            }
            Text(snapshotStatus(snap))
              .font(.system(size: 9, weight: .semibold))
              .foregroundColor(MUTED)
              .lineLimit(2)
            Spacer(minLength: 0)
          }
        }
      )
    }

    return AnyView(
      Shell {
        HStack(alignment: .top, spacing: 10) {
          VStack(alignment: .leading, spacing: 7) {
            Header(snap: snap, left: left)

            HStack(spacing: 3) {
              ForEach(Array(shared.prefix(3))) { h in Ring(h: h, you: you, partner: partner) }
              Legend(partnerName: snap.partnerName ?? "Partner", you: you, partner: partner)
            }

            if personal.isEmpty {
              Text(snapshotStatus(snap))
                .font(.system(size: 10, weight: .semibold))
                .foregroundColor(MUTED)
                .lineLimit(1)
            } else {
              HStack(spacing: 6) {
                ForEach(Array(personal.prefix(2))) { h in
                  PersonalPill(h: h, you: you, partner: partner)
                }
              }
            }

            Spacer(minLength: 0)
          }

          Side(snap: snap, you: you)
        }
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
   * The app reloads the timeline itself on every change, so this only covers the case where the app
   * never runs: one entry now, and another just after midnight so a finished day turns over to
   * "A new day" without being opened.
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
          .containerBackground(SURFACE, for: .widget)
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
