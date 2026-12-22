import SwiftUI

enum Theme {
    static let navy = Color(red: 0.04, green: 0.09, blue: 0.16)
    static let navy2 = Color(red: 0.07, green: 0.14, blue: 0.24)
    static let gold = Color(red: 0.79, green: 0.64, blue: 0.15)
    static let goldSoft = Color(red: 0.98, green: 0.93, blue: 0.80)
    static let bg = Color(red: 0.96, green: 0.97, blue: 0.99)
    static let ink = Color(red: 0.06, green: 0.12, blue: 0.20)
    static let muted = Color(red: 0.42, green: 0.48, blue: 0.57)
    static let green = Color(red: 0.08, green: 0.62, blue: 0.36)
    static let red = Color(red: 0.85, green: 0.22, blue: 0.22)
}

struct Card<Content: View>: View {
    @ViewBuilder var content: Content
    var body: some View {
        content
            .padding(16)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Color.white)
            .clipShape(RoundedRectangle(cornerRadius: 20, style: .continuous))
            .shadow(color: .black.opacity(0.06), radius: 14, x: 0, y: 6)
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
            .background(Theme.gold)
            .foregroundColor(.white)
            .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
        }
        .buttonStyle(.plain)
    }
}

struct Chip: View {
    var text: String
    var color: Color = Theme.navy
    var body: some View {
        Text(text)
            .font(.caption.weight(.bold))
            .padding(.horizontal, 10).padding(.vertical, 6)
            .background(color.opacity(0.12))
            .foregroundColor(color)
            .clipShape(Capsule())
    }
}

struct EagleMark: View {
    var size: CGFloat = 56
    var body: some View {
        ZStack {
            RoundedRectangle(cornerRadius: size * 0.28, style: .continuous).fill(Theme.navy)
            Text("🦅").font(.system(size: size * 0.52))
        }
        .frame(width: size, height: size)
    }
}

struct StatusSteps: View {
    var status: OrderStatus
    let labels = ["استلمنا", "اتقبل", "الطيّار للمحل", "في الطريق", "اتسلّم"]
    var body: some View {
        HStack(spacing: 4) {
            ForEach(0..<5, id: \.self) { i in
                VStack(spacing: 5) {
                    Circle()
                        .fill(i <= status.step && status != .rejected ? Theme.gold : Color.gray.opacity(0.25))
                        .frame(width: 11, height: 11)
                    Text(labels[i]).font(.system(size: 9, weight: .semibold))
                        .foregroundColor(i <= status.step ? Theme.ink : Theme.muted)
                        .lineLimit(1).minimumScaleFactor(0.7)
                }
                .frame(maxWidth: .infinity)
                if i < 4 {
                    Rectangle()
                        .fill(i < status.step ? Theme.gold : Color.gray.opacity(0.2))
                        .frame(height: 3).clipShape(Capsule())
                        .padding(.bottom, 18)
                }
            }
        }
    }
}
