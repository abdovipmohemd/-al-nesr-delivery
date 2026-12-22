import SwiftUI
import UIKit

struct ContentView: View {
    @EnvironmentObject var store: Store
    @State private var splashDone = false

    var body: some View {
        ZStack {
            Theme.bg.ignoresSafeArea()
            if !splashDone {
                SplashView { finishSplash() }
                    .transition(.opacity)
                    .zIndex(2)
            } else if let role = store.role {
                switch role {
                case .admin: AdminHome()
                case .shop: ShopHome()
                case .courier: CourierHome()
                case .customer: CustomerHome()
                }
            } else {
                LoginHome()
            }
            if let toast = store.toast {
                VStack {
                    Spacer()
                    Text(toast)
                        .font(.subheadline.bold()).foregroundColor(Theme.goldBright)
                        .padding(.horizontal, 18).padding(.vertical, 12)
                        .background(Theme.navy).clipShape(Capsule())
                        .overlay(Capsule().stroke(Theme.gold.opacity(0.6), lineWidth: 1))
                        .shadow(radius: 10)
                        .padding(.bottom, 96)
                }
                .transition(.move(edge: .bottom).combined(with: .opacity))
                .zIndex(3)
            }
        }
        .animation(.easeInOut(duration: 0.45), value: splashDone)
        .animation(.easeInOut(duration: 0.3), value: store.toast)
        .onAppear {
            Notify.requestPermission()
            LocationManager.shared.onUpdate = { coord, speed in
                Task { @MainActor in store.updateMyLocation(coord, speed: speed) }
            }
            DispatchQueue.main.asyncAfter(deadline: .now() + 3.6) { finishSplash() }
        }
    }
    private func finishSplash() {
        guard !splashDone else { return }
        withAnimation(.easeInOut(duration: 0.45)) { splashDone = true }
    }
}

// MARK: - Animated intro (video-like, ~3.5s, tap to skip)

struct SplashView: View {
    var onFinish: () -> Void = {}
    @State private var logoIn = false
    @State private var shine = false
    @State private var bagIn = false
    @State private var itemsIn = false
    @State private var scooterIn = false
    @State private var textIn = false
    @State private var sparkle = false
    @State private var progress: CGFloat = 0

    private let sparks: [(CGFloat, CGFloat, CGFloat)] = [
        (-150, -300, 14), (138, -262, 18), (-118, -150, 11), (158, -96, 13),
        (-164, 10, 16), (150, 70, 11), (-84, -360, 10), (92, -350, 12),
        (-150, 190, 10), (158, 230, 14)
    ]

    var body: some View {
        GeometryReader { geo in
            ZStack {
                RadialGradient(colors: [Color(red: 0.20, green: 0.16, blue: 0.06),
                                        Color.black, Color.black],
                               center: .init(x: 0.5, y: 0.36),
                               startRadius: 30, endRadius: 620)
                    .ignoresSafeArea()
                Circle().fill(Theme.gold.opacity(0.16))
                    .frame(width: 340, height: 340).blur(radius: 60)
                    .offset(y: -geo.size.height * 0.18)

                ForEach(Array(sparks.enumerated()), id: \.offset) { i, sp in
                    Image(systemName: "sparkle")
                        .font(.system(size: sp.2))
                        .foregroundColor(Theme.goldBright.opacity(sparkle ? 0.95 : 0.2))
                        .scaleEffect(sparkle ? 1.3 : 0.6)
                        .offset(x: sp.0, y: sp.1)
                        .animation(.easeInOut(duration: 0.7).repeatForever(autoreverses: true)
                            .delay(Double(i) * 0.11), value: sparkle)
                }

                VStack(spacing: 0) {
                    Spacer(minLength: 30)

                    // Logo reveal with expanding gold rings + shine sweep
                    ZStack {
                        ForEach(0..<2, id: \.self) { i in
                            Circle()
                                .stroke(Theme.gold.opacity(0.55 - Double(i) * 0.25), lineWidth: 2)
                                .frame(width: logoIn ? 252 + CGFloat(i) * 44 : 130,
                                       height: logoIn ? 252 + CGFloat(i) * 44 : 130)
                                .opacity(logoIn ? 1 : 0)
                                .animation(.easeOut(duration: 1.1).delay(Double(i) * 0.18), value: logoIn)
                        }
                        // gold wings opening
                        ForEach(0..<3, id: \.self) { i in
                            Capsule().fill(Theme.goldGradient)
                                .frame(width: 96 - CGFloat(i) * 18, height: 8)
                                .rotationEffect(.degrees(-26 + Double(i) * 14))
                                .offset(x: logoIn ? -132 : -36, y: -40 + CGFloat(i) * 34)
                            Capsule().fill(Theme.goldGradient)
                                .frame(width: 96 - CGFloat(i) * 18, height: 8)
                                .rotationEffect(.degrees(26 - Double(i) * 14))
                                .offset(x: logoIn ? 132 : 36, y: -40 + CGFloat(i) * 34)
                        }
                        NesrLogoView(size: 212)
                            .overlay(
                                LinearGradient(colors: [.clear, .white.opacity(0.55), .clear],
                                               startPoint: .topLeading, endPoint: .bottomTrailing)
                                    .frame(width: 90, height: 300)
                                    .rotationEffect(.degrees(24))
                                    .offset(x: shine ? 190 : -190)
                                    .clipShape(Circle())
                            )
                    }
                    .scaleEffect(logoIn ? 1 : 0.2)
                    .offset(y: logoIn ? 0 : -170)
                    .rotationEffect(.degrees(logoIn ? 0 : -16))
                    .opacity(logoIn ? 1 : 0)

                    Text("النسر للتوصيل")
                        .font(.system(size: 42, weight: .heavy)).foregroundColor(.white)
                        .padding(.top, 18)
                        .opacity(textIn ? 1 : 0).offset(y: textIn ? 0 : 22)
                    Text("ELNESR · سرعة .. ثقة .. أمان")
                        .font(.caption.bold()).tracking(3).foregroundColor(Theme.goldBright)
                        .padding(.top, 6)
                        .opacity(textIn ? 1 : 0)

                    DeliveryBagView(itemsIn: itemsIn, bagIn: bagIn)
                        .scaleEffect(0.82)
                        .frame(height: 205)
                        .padding(.top, 2)

                    // Road + scooter crossing with speed lines
                    ZStack {
                        Capsule().fill(Theme.gold.opacity(0.30))
                            .frame(width: min(geo.size.width - 56, 340), height: 3).offset(y: 26)
                        HStack(spacing: 14) {
                            ForEach(0..<6, id: \.self) { _ in
                                Capsule().fill(.white.opacity(0.5)).frame(width: 22, height: 3)
                            }
                        }.offset(y: 26)
                        HStack(spacing: 5) {
                            ForEach(0..<4, id: \.self) { _ in
                                Capsule().fill(Theme.goldBright).frame(width: 28, height: 4)
                            }
                        }
                        .offset(x: scooterIn ? 34 : -geo.size.width * 0.62, y: 0)
                        .opacity(scooterIn ? 0.9 : 0)
                        Text("🛵").font(.system(size: 56))
                            .scaleEffect(x: -1, y: 1)
                            .offset(x: scooterIn ? geo.size.width * 0.30 : -geo.size.width * 0.55, y: -6)
                    }
                    .frame(height: 62)
                    .animation(.easeInOut(duration: 1.5), value: scooterIn)

                    // Gold progress bar
                    ZStack(alignment: .leading) {
                        Capsule().fill(.white.opacity(0.16)).frame(width: 168, height: 5)
                        Capsule().fill(Theme.goldGradient)
                            .frame(width: 168 * progress, height: 5)
                    }
                    .padding(.top, 18)

                    Text("لتوصيل الطلبات داخل المنصورة")
                        .font(.subheadline).foregroundColor(.white.opacity(0.75))
                        .padding(.top, 12).opacity(textIn ? 1 : 0)
                    Text("دوس في أي حتة للتخطي")
                        .font(.caption2).foregroundColor(.white.opacity(0.4))
                        .padding(.top, 4).opacity(textIn ? 1 : 0)

                    Spacer(minLength: 24)
                }
                .frame(width: geo.size.width, height: geo.size.height)
            }
            .contentShape(Rectangle())
            .onTapGesture { onFinish() }
        }
        .onAppear {
            sparkle = true
            withAnimation(.spring(response: 0.78, dampingFraction: 0.56)) { logoIn = true }
            withAnimation(.easeInOut(duration: 1.0).delay(0.55)) { shine = true }
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.45) { bagIn = true }
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.70) { itemsIn = true }
            DispatchQueue.main.asyncAfter(deadline: .now() + 1.05) { scooterIn = true }
            DispatchQueue.main.asyncAfter(deadline: .now() + 1.30) {
                withAnimation(.easeOut(duration: 0.55)) { textIn = true }
            }
            withAnimation(.linear(duration: 3.4)) { progress = 1 }
            UIImpactFeedbackGenerator(style: .light).impactOccurred()
        }
    }
}

struct DeliveryBagView: View {
    var itemsIn: Bool
    var bagIn: Bool
    private let items: [(String, CGFloat, CGFloat)] = [
        ("🍟", -88, 36), ("🥤", -50, 56), ("🍔", 0, 48),
        ("🥖", 54, 58), ("🍕", 90, 36), ("🍓", 68, 24), ("🥬", -70, 22)
    ]
    var body: some View {
        ZStack {
            Ellipse().fill(Color.black.opacity(0.45)).frame(width: 235, height: 26)
                .blur(radius: 8).offset(y: 120).opacity(bagIn ? 1 : 0)
            ForEach(Array(items.enumerated()), id: \.offset) { i, item in
                Text(item.0).font(.system(size: i == 2 ? 64 : 44))
                    .offset(x: item.1, y: itemsIn ? -item.2 : -340)
                    .rotationEffect(.degrees(itemsIn ? Double(i % 3 - 1) * 8 : Double(i) * 26))
                    .opacity(itemsIn ? 1 : 0)
                    .animation(.spring(response: 0.62, dampingFraction: 0.55)
                        .delay(Double(i) * 0.13), value: itemsIn)
            }
            ZStack {
                Path { path in
                    path.move(to: CGPoint(x: 18, y: 18)); path.addLine(to: CGPoint(x: 52, y: 0))
                    path.addLine(to: CGPoint(x: 52, y: 168)); path.addLine(to: CGPoint(x: 18, y: 150))
                    path.closeSubpath()
                }.fill(Color(red: 0.70, green: 0.50, blue: 0.28))
                RoundedRectangle(cornerRadius: 10, style: .continuous)
                    .fill(LinearGradient(colors: [Color(red: 0.95, green: 0.78, blue: 0.52),
                                                  Color(red: 0.83, green: 0.60, blue: 0.33)],
                                         startPoint: .top, endPoint: .bottom))
                    .frame(width: 220, height: 170).offset(x: 34)
                RoundedRectangle(cornerRadius: 4).fill(Color(red: 0.60, green: 0.41, blue: 0.22))
                    .frame(width: 220, height: 12).offset(x: 34, y: -79)
                Path { path in
                    path.move(to: CGPoint(x: -8, y: -72))
                    path.addQuadCurve(to: CGPoint(x: 76, y: -72), control: CGPoint(x: 34, y: -16))
                }.stroke(Color.black, style: StrokeStyle(lineWidth: 5, lineCap: .round))
                VStack(spacing: 2) {
                    NesrLogoView(size: 62)
                    Text("النسر").font(.system(size: 24, weight: .heavy)).foregroundColor(.black)
                }.offset(x: 34, y: 24)
            }
            .frame(width: 262, height: 192)
            .offset(y: bagIn ? 30 : 200)
            .rotationEffect(.degrees(bagIn ? -1.5 : 4))
            .animation(.spring(response: 0.75, dampingFraction: 0.70), value: bagIn)
        }
        .frame(height: 252)
    }
}

// MARK: - Login

struct LoginHome: View {
    @EnvironmentObject var store: Store
    @State private var selectedRole: Role?
    @State private var appeared = false
    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 16) {
                    VStack(spacing: 10) {
                        NesrLogoView(size: 122)
                        Text("النسر للتوصيل")
                            .font(.system(size: 32, weight: .heavy)).foregroundColor(.white)
                        Text("لتوصيل الطلبات داخل المنصورة")
                            .font(.subheadline).foregroundColor(.white.opacity(0.85))
                        Text("سرعة .. ثقة .. أمان")
                            .font(.caption.bold()).tracking(2).foregroundColor(Theme.goldBright)
                    }
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 30)
                    .background(Theme.blackGradient)
                    .clipShape(RoundedRectangle(cornerRadius: 28, style: .continuous))
                    .overlay(RoundedRectangle(cornerRadius: 28, style: .continuous)
                        .stroke(Theme.gold.opacity(0.55), lineWidth: 1))
                    .padding(.horizontal, 16).padding(.top, 12)

                    SectionTitle(title: "ادخل على حسابك",
                                 subtitle: "اختار نوع الحساب وكمل بالرقم السري")
                        .padding(.horizontal, 20).padding(.top, 4)

                    ForEach(Array(Role.allCases.enumerated()), id: \.element.id) { idx, role in
                        Button { selectedRole = role } label: {
                            HStack(spacing: 14) {
                                ZStack {
                                    Circle().fill(Theme.navy).frame(width: 56, height: 56)
                                        .overlay(Circle().stroke(Theme.gold, lineWidth: 1.5))
                                    Text(role.icon).font(.system(size: 27))
                                }
                                VStack(alignment: .leading, spacing: 3) {
                                    Text("دخول \(role.title)").font(.headline).foregroundColor(Theme.ink)
                                    Text(role.subtitle).font(.subheadline).foregroundColor(Theme.muted)
                                        .multilineTextAlignment(.leading)
                                }
                                Spacer()
                                Image(systemName: "chevron.left").foregroundColor(Theme.gold)
                                    .font(.subheadline.bold())
                            }
                            .padding(16)
                            .background(Color.white)
                            .clipShape(RoundedRectangle(cornerRadius: 20, style: .continuous))
                            .overlay(RoundedRectangle(cornerRadius: 20, style: .continuous)
                                .stroke(Theme.line, lineWidth: 1))
                            .shadow(color: .black.opacity(0.05), radius: 10, x: 0, y: 4)
                        }
                        .buttonStyle(.plain).padding(.horizontal, 16)
                        .opacity(appeared ? 1 : 0)
                        .offset(y: appeared ? 0 : 24)
                        .animation(.spring(response: 0.55, dampingFraction: 0.82)
                            .delay(Double(idx) * 0.09), value: appeared)
                    }

                    Text("نسخة تجريبية على الجهاز — البيانات التجريبية معلّمة، والنسخة الكاملة مربوطة بسيرفر PHP+MySQL.")
                        .font(.caption).foregroundColor(Theme.muted)
                        .multilineTextAlignment(.center)
                        .padding(.horizontal, 30).padding(.vertical, 10)
                }
            }
            .background(Theme.bg)
            .navigationBarHidden(true)
            .onAppear { appeared = true }
            .sheet(item: $selectedRole) { role in
                LoginSheet(role: role).environmentObject(store)
            }
        }
    }
}

struct LoginSheet: View {
    @EnvironmentObject var store: Store
    @Environment(\.dismiss) var dismiss
    var role: Role
    @State private var pin = ""
    @State private var phone = ""
    @State private var selectedId = 1
    @State private var error = ""

    var body: some View {
        VStack(spacing: 16) {
            ZStack {
                Circle().fill(Theme.navy).frame(width: 92, height: 92)
                    .overlay(Circle().stroke(Theme.gold, lineWidth: 2))
                Text(role.icon).font(.system(size: 44))
            }.padding(.top, 28)
            VStack(spacing: 4) {
                Text("دخول \(role.title)").font(.title2.bold()).foregroundColor(Theme.ink)
                Text(role.subtitle).font(.subheadline).foregroundColor(Theme.muted)
                    .multilineTextAlignment(.center)
            }
            .padding(.horizontal, 24)

            if role == .shop {
                Picker("المحل", selection: $selectedId) {
                    ForEach(store.shops) { s in Text("\(s.name) · \(s.zone)").tag(s.id) }
                }.pickerStyle(.menu).tint(Theme.gold)
            }
            if role == .courier {
                Picker("الطيّار", selection: $selectedId) {
                    ForEach(store.couriers) { c in Text("\(c.name) · \(c.zone)").tag(c.id) }
                }.pickerStyle(.menu).tint(Theme.gold)
            }
            if role == .customer {
                TextField("رقم موبايلك", text: $phone)
                    .keyboardType(.phonePad).multilineTextAlignment(.center)
                    .font(.title3.bold()).padding(14).background(Theme.bg)
                    .clipShape(RoundedRectangle(cornerRadius: 16))
                    .overlay(RoundedRectangle(cornerRadius: 16).stroke(Theme.line, lineWidth: 1))
                    .padding(.horizontal, 24)
            } else {
                SecureField("الرقم السري", text: $pin)
                    .keyboardType(.numberPad).multilineTextAlignment(.center)
                    .font(.title3.bold()).padding(14).background(Theme.bg)
                    .clipShape(RoundedRectangle(cornerRadius: 16))
                    .overlay(RoundedRectangle(cornerRadius: 16).stroke(Theme.line, lineWidth: 1))
                    .padding(.horizontal, 24)
                Text(role == .admin ? "تجريبي: 123456" : role == .shop ? "تجريبي: 1111" : "تجريبي: 2222")
                    .font(.caption).foregroundColor(Theme.muted)
            }
            if !error.isEmpty {
                Text(error).font(.subheadline.bold()).foregroundColor(Theme.red)
            }
            GoldButton(title: "دخول") {
                if store.login(role: role, pin: pin, selectedId: selectedId, phone: phone) {
                    UINotificationFeedbackGenerator().notificationOccurred(.success)
                    dismiss()
                } else {
                    error = role == .customer ? "اكتب رقم موبايل صحيح" : "الرقم السري غلط"
                    UINotificationFeedbackGenerator().notificationOccurred(.error)
                }
            }
            .padding(.horizontal, 24)
            Spacer()
        }
        .background(Color.white)
        .environment(\.layoutDirection, .rightToLeft)
        .presentationDetents([.medium, .large])
    }
}

// MARK: - Top bar (black + gold, logo mark)

struct TopBar: View {
    @EnvironmentObject var store: Store
    var title: String
    var body: some View {
        HStack(spacing: 12) {
            NesrLogoView(size: 46)
            VStack(alignment: .leading, spacing: 1) {
                Text("النسر للتوصيل").font(.headline).foregroundColor(.white)
                Text(title).font(.caption).foregroundColor(Theme.goldBright)
            }
            Spacer()
            Button("خروج") { store.logout() }
                .font(.subheadline.bold()).foregroundColor(Theme.goldBright)
                .padding(.horizontal, 15).padding(.vertical, 8)
                .overlay(Capsule().stroke(Theme.gold.opacity(0.8), lineWidth: 1))
        }
        .padding(.horizontal, 16).padding(.vertical, 10)
        .background(Theme.blackGradient)
    }
}
