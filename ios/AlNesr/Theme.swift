import SwiftUI
import UIKit

/// Al-Nesr identity: black + gold (from the company logo), warm off-white
/// surfaces, one clean card per item — never stacked pills.
enum Theme {
    static let navy = Color(red: 0.05, green: 0.05, blue: 0.06)      // logo black
    static let navy2 = Color(red: 0.13, green: 0.12, blue: 0.10)
    static let gold = Color(red: 0.85, green: 0.64, blue: 0.13)
    static let goldBright = Color(red: 0.98, green: 0.80, blue: 0.25)
    static let goldSoft = Color(red: 0.98, green: 0.94, blue: 0.82)
    static let bg = Color(red: 0.97, green: 0.96, blue: 0.94)
    static let ink = Color(red: 0.09, green: 0.09, blue: 0.10)
    static let muted = Color(red: 0.45, green: 0.44, blue: 0.42)
    static let line = Color(red: 0.90, green: 0.88, blue: 0.84)
    static let green = Color(red: 0.10, green: 0.60, blue: 0.34)
    static let red = Color(red: 0.82, green: 0.20, blue: 0.20)

    static var goldGradient: LinearGradient {
        LinearGradient(colors: [goldBright, gold],
                       startPoint: .topLeading, endPoint: .bottomTrailing)
    }
    static var blackGradient: LinearGradient {
        LinearGradient(colors: [Color(red: 0.16, green: 0.14, blue: 0.09), .black],
                       startPoint: .topLeading, endPoint: .bottomTrailing)
    }
}

/// One clean white card. Content is a single vertical stack — this is the
/// fix for the old layout where every row rendered as its own stacked pill.
struct Card<Content: View>: View {
    var padding: CGFloat = 16
    @ViewBuilder var content: Content
    var body: some View {
        VStack(alignment: .leading, spacing: 12) { content }
            .padding(padding)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Color.white)
            .clipShape(RoundedRectangle(cornerRadius: 20, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 20, style: .continuous)
                .stroke(Theme.line, lineWidth: 1))
            .shadow(color: .black.opacity(0.05), radius: 10, x: 0, y: 4)
    }
}

struct SectionTitle: View {
    var title: String
    var subtitle: String = ""
    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(title).font(.headline).foregroundColor(Theme.ink)
            if !subtitle.isEmpty {
                Text(subtitle).font(.caption).foregroundColor(Theme.muted)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

/// Three numbers in ONE strip card, divided by hairlines.
struct StatStrip: View {
    var items: [(icon: String, value: String, label: String)]
    var body: some View {
        HStack(spacing: 0) {
            ForEach(Array(items.enumerated()), id: \.offset) { i, item in
                VStack(spacing: 3) {
                    Text(item.icon).font(.system(size: 19))
                    Text(item.value).font(.title3.bold()).foregroundColor(Theme.ink)
                    Text(item.label).font(.caption).foregroundColor(Theme.muted)
                }
                .frame(maxWidth: .infinity)
                if i < items.count - 1 {
                    Rectangle().fill(Theme.line).frame(width: 1, height: 44)
                }
            }
        }
        .padding(.vertical, 14)
        .background(Color.white)
        .clipShape(RoundedRectangle(cornerRadius: 20, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 20, style: .continuous)
            .stroke(Theme.line, lineWidth: 1))
        .shadow(color: .black.opacity(0.05), radius: 10, x: 0, y: 4)
    }
}

struct GoldButton: View {
    var title: String
    var icon: String = ""
    var action: () -> Void
    var body: some View {
        Button(action: action) {
            HStack(spacing: 8) {
                if !icon.isEmpty { Text(icon) }
                Text(title).fontWeight(.bold)
            }
            .frame(maxWidth: .infinity)
            .padding(.vertical, 14)
            .background(Theme.goldGradient)
            .foregroundColor(.black)
            .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
        }
        .buttonStyle(.plain)
    }
}

struct DarkButton: View {
    var title: String
    var action: () -> Void
    var body: some View {
        Button(action: action) {
            Text(title).font(.subheadline.bold())
                .frame(maxWidth: .infinity).padding(.vertical, 14)
                .background(Theme.navy).foregroundColor(Theme.goldBright)
                .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
        }
        .buttonStyle(.plain)
    }
}

struct Chip: View {
    var text: String
    var color: Color = Theme.ink
    var body: some View {
        Text(text)
            .font(.caption.weight(.bold))
            .padding(.horizontal, 10).padding(.vertical, 6)
            .background(color.opacity(0.10))
            .foregroundColor(color)
            .clipShape(Capsule())
    }
}

struct EagleMark: View {
    var size: CGFloat = 56
    var body: some View { NesrLogoView(size: size) }
}

/// Compact progress: one gold bar + the five labels in a single row.
struct StatusSteps: View {
    var status: OrderStatus
    let labels = ["استلمنا", "اتقبل", "للمحل", "في الطريق", "اتسلّم"]
    var body: some View {
        VStack(spacing: 7) {
            GeometryReader { geo in
                ZStack(alignment: .leading) {
                    Capsule().fill(Theme.line).frame(height: 5)
                    Capsule().fill(status == .rejected ? AnyShapeStyle(Theme.red) : AnyShapeStyle(Theme.goldGradient))
                        .frame(width: geo.size.width * CGFloat(status.step + 1) / 5.0, height: 5)
                }
            }
            .frame(height: 5)
            HStack(spacing: 0) {
                ForEach(0..<5, id: \.self) { i in
                    Text(labels[i])
                        .font(.system(size: 10, weight: i == status.step ? .bold : .regular))
                        .foregroundColor(i <= status.step ? Theme.ink : Theme.muted)
                        .lineLimit(1).minimumScaleFactor(0.7)
                        .frame(maxWidth: .infinity)
                }
            }
        }
    }
}

/// Labelled text field used across forms and settings.
struct NesrField: View {
    var label: String
    @Binding var text: String
    var keyboard: UIKeyboardType = .default
    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(label).font(.caption.bold()).foregroundColor(Theme.muted)
            TextField(label, text: $text)
                .keyboardType(keyboard)
                .padding(13)
                .background(Theme.bg)
                .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
                .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous)
                    .stroke(Theme.line, lineWidth: 1))
        }
    }
}
