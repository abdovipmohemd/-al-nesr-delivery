import SwiftUI
import UIKit

struct ContentView: View {
    @EnvironmentObject var store: Store
    @AppStorage("seenOnboarding") private var seenOnboarding = false
    @State private var splashDone = false

    var body: some View {
        ZStack {
            Theme.bg.ignoresSafeArea()
            if !splashDone {
                SplashView().transition(.opacity)
            } else if !seenOnboarding {
                OnboardingView { seenOnboarding = true }
                    .transition(.opacity)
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
                        .font(.subheadline.bold()).foregroundColor(.white)
                        .padding(.horizontal, 18).padding(.vertical, 12)
                        .background(Theme.navy).clipShape(Capsule())
                        .shadow(radius: 10)
                        .padding(.bottom, 96)
                }
                .transition(.move(edge: .bottom).combined(with: .opacity))
            }
        }
        .animation(.easeInOut(duration: 0.35), value: splashDone)
        .animation(.easeInOut(duration: 0.3), value: store.toast)
        .onAppear {
            Notify.requestPermission()
            LocationManager.shared.onUpdate = { coord, speed in
                Task { @MainActor in store.updateMyLocation(coord, speed: speed) }
            }
            DispatchQueue.main.asyncAfter(deadline: .now() + 3.0) { splashDone = true }
        }
    }
}

struct DeliveryBagView: View {
    var itemsIn: Bool
    var bagIn: Bool
    let items: [(String, CGFloat, CGFloat)] = [
        ("🍟", -86, 34), ("🥤", -48, 52), ("🍔", 0, 44),
        ("🥖", 52, 54), ("🍕", 88, 34), ("🍓", 66, 22), ("🥬", -68, 20)
    ]
    var body: some View {
        ZStack {
            Ellipse().fill(Color.black.opacity(0.35)).frame(width: 230, height: 26)
                .blur(radius: 8).offset(y: 118).opacity(bagIn ? 1 : 0)
            ForEach(Array(items.enumerated()), id: \.offset) { i, item in
                Text(item.0).font(.system(size: i == 2 ? 62 : 42))
                    .offset(x: item.1, y: itemsIn ? -item.2 : -330)
                    .rotationEffect(.degrees(itemsIn ? Double(i % 3 - 1) * 7 : Double(i) * 24))
                    .opacity(itemsIn ? 1 : 0)
                    .animation(.spring(response: 0.62, dampingFraction: 0.58)
                        .delay(0.75 + Double(i) * 0.13), value: itemsIn)
            }
            ZStack {
                // side fold
                Path { path in
                    path.move(to: CGPoint(x: 18, y: 18)); path.addLine(to: CGPoint(x: 52, y: 0))
                    path.addLine(to: CGPoint(x: 52, y: 168)); path.addLine(to: CGPoint(x: 18, y: 150))
                    path.closeSubpath()
                }.fill(Color(red: 0.72, green: 0.52, blue: 0.30))
                RoundedRectangle(cornerRadius: 8, style: .continuous)
                    .fill(LinearGradient(colors: [Color(red: 0.93, green: 0.76, blue: 0.52),
                                                  Color(red: 0.82, green: 0.60, blue: 0.34)],
                                         startPoint: .top, endPoint: .bottom))
                    .frame(width: 218, height: 168).offset(x: 34)
                RoundedRectangle(cornerRadius: 4).fill(Color(red: 0.62, green: 0.43, blue: 0.24))
                    .frame(width: 218, height: 12).offset(x: 34, y: -78)
                Path { path in
                    path.move(to: CGPoint(x: -8, y: -72))
                    path.addQuadCurve(to: CGPoint(x: 76, y: -72), control: CGPoint(x: 34, y: -18))
                }.stroke(Theme.navy, style: StrokeStyle(lineWidth: 5, lineCap: .round))
                VStack(spacing: 0) {
                    Text("🦅").font(.system(size: 54))
                    Text("النسر").font(.system(size: 25, weight: .heavy)).foregroundColor(Theme.navy)
                }.offset(x: 34, y: 22)
            }
            .frame(width: 260, height: 190)
            .offset(y: bagIn ? 28 : 190)
            .rotationEffect(.degrees(bagIn ? -1.5 : 3))
            .animation(.spring(response: 0.75, dampingFraction: 0.72), value: bagIn)
        }
        .frame(height: 250)
    }
}

struct SplashView: View {
    @State private var logoIn = false
    @State private var bagIn = false
    @State private var itemsIn = false
    @State private var textIn = false
    @State private var sparkle = false
    @State private var spin = false
    let sparks: [(CGFloat, CGFloat, CGFloat)] = [
        (-140, -250, 13), (128, -215, 17), (-102, -105, 10), (150, -70, 12),
        (-158, 40, 15), (142, 92, 10), (-70, -315, 9), (82, -300, 11)
    ]
    var body: some View {
        ZStack {
            RadialGradient(colors: [Color(red:0.16,green:0.13,blue:0.05), Color.black, Color.black],
                           center: .center, startRadius: 40, endRadius: 560).ignoresSafeArea()
            Circle().fill(Theme.gold.opacity(0.13)).frame(width: 330, height: 330)
                .blur(radius: 55).offset(y: -90)
            ForEach(Array(sparks.enumerated()), id: \.offset) { i, sp in
                Image(systemName: "sparkle").font(.system(size: sp.2))
                    .foregroundColor(Theme.gold.opacity(sparkle ? 0.95 : 0.25))
                    .scaleEffect(sparkle ? 1.25 : 0.65)
                    .offset(x: sp.0, y: sp.1)
                    .animation(.easeInOut(duration: 0.75).repeatForever(autoreverses: true)
                        .delay(Double(i) * 0.12), value: sparkle)
            }
            VStack(spacing: 4) {
                Spacer(minLength: 36)
                ZStack {
                    // expanding gold wing arcs
                    ForEach(0..<3, id: \.self) { i in
                        Capsule().fill(Theme.gold.opacity(0.85 - Double(i) * 0.22))
                            .frame(width: 92 - CGFloat(i) * 16, height: 7)
                            .rotationEffect(.degrees(-24 + Double(i) * 13))
                            .offset(x: logoIn ? -118 : -30, y: -34 + CGFloat(i) * 30)
                        Capsule().fill(Theme.gold.opacity(0.85 - Double(i) * 0.22))
                            .frame(width: 92 - CGFloat(i) * 16, height: 7)
                            .rotationEffect(.degrees(24 - Double(i) * 13))
                            .offset(x: logoIn ? 118 : 30, y: -34 + CGFloat(i) * 30)
                    }
                    Circle().stroke(Theme.gold.opacity(0.35), lineWidth: 2)
                        .frame(width: logoIn ? 238 : 120, height: logoIn ? 238 : 120)
                    NesrLogoView(size: 205)
                }
                .scaleEffect(logoIn ? 1 : 0.25)
                .offset(y: logoIn ? 0 : -150)
                .rotationEffect(.degrees(logoIn ? 0 : -14))
                .opacity(logoIn ? 1 : 0)
                Text("النسر للتوصيل").font(.system(size: 40, weight: .heavy)).foregroundColor(.white)
                    .opacity(textIn ? 1 : 0).offset(y: textIn ? 0 : 18)
                Text("ELNESR · سرعة .. ثقة .. أمان").font(.caption.bold()).tracking(3)
                    .foregroundColor(Theme.gold).opacity(textIn ? 1 : 0)
                DeliveryBagView(itemsIn: itemsIn, bagIn: bagIn).padding(.top, 8)
                ZStack {
                    Capsule().fill(Theme.gold.opacity(0.35)).frame(width: 300, height: 3).offset(y: 24)
                    HStack(spacing: 5) {
                        ForEach(0..<4, id: \.self) { _ in
                            Capsule().fill(Theme.gold).frame(width: 26, height: 4)
                        }
                    }.offset(x: itemsIn ? -72 : -190, y: 2).opacity(itemsIn ? 0.9 : 0)
                    Text("🛵").font(.system(size: 52))
                        .scaleEffect(x: -1, y: 1)
                        .offset(x: itemsIn ? 118 : -230, y: -4)
                        .animation(.easeInOut(duration: 1.35).delay(0.25), value: itemsIn)
                }.frame(height: 58)
                HStack(spacing: 9) {
                    ForEach(0..<3, id: \.self) { i in
                        Circle().fill(Theme.gold).frame(width: 8, height: 8)
                            .scaleEffect(spin ? 1.35 : 0.7).opacity(spin ? 1 : 0.4)
                            .animation(.easeInOut(duration: 0.45).repeatForever(autoreverses: true)
                                .delay(Double(i) * 0.15), value: spin)
                    }
                }.padding(.top, 16)
                Text("لتوصيل الطلبات داخل المنصورة").font(.subheadline).foregroundColor(.white.opacity(0.72))
                    .padding(.top, 8).opacity(textIn ? 1 : 0)
                Spacer(minLength: 26)
            }
        }
        .onAppear {
            sparkle = true; spin = true
            withAnimation(.spring(response: 0.72, dampingFraction: 0.58)) { logoIn = true }
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) { bagIn = true }
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.55) { itemsIn = true }
            DispatchQueue.main.asyncAfter(deadline: .now() + 1.25) {
                withAnimation(.easeOut(duration: 0.55)) { textIn = true }
            }
            UIImpactFeedbackGenerator(style: .light).impactOccurred()
        }
    }
}

struct OnboardingView: View {
    var done: () -> Void
    @State private var page = 0
    let pages: [(String, String, String)] = [
        ("🦅", "شركة توصيل الدقهلية", "المنصورة وطلخا وأجا وميت غمر وكل مراكز الدقهلية، بهوية النسر."),
        ("🏍️", "تتبع حي لحظة بلحظة", "كل طيّار على الخريطة، GPS شغال حتى والتطبيق في الخلفية."),
        ("🔐", "استلام بالكود", "المحل يقول كود الاستلام للطيّار، والأدمن شايف كل حاجة فورًا.")
    ]
    var body: some View {
        VStack(spacing: 22) {
            Spacer()
            Text(pages[page].0).font(.system(size: 84))
                .transition(.scale.combined(with: .opacity)).id(page)
            Text(pages[page].1).font(.title.bold()).foregroundColor(Theme.ink)
            Text(pages[page].2).font(.body).foregroundColor(Theme.muted)
                .multilineTextAlignment(.center).padding(.horizontal, 34)
            HStack(spacing: 8) {
                ForEach(0..<3, id: \.self) { i in
                    Capsule().fill(i == page ? Theme.gold : Color.gray.opacity(0.3))
                        .frame(width: i == page ? 26 : 9, height: 9)
                }
            }
            Spacer()
            GoldButton(title: page == 2 ? "ابدأ دلوقتي" : "التالي") {
                UIImpactFeedbackGenerator(style: .medium).impactOccurred()
                if page == 2 { done() } else { withAnimation { page += 1 } }
            }
            .padding(.horizontal, 24).padding(.bottom, 30)
        }
        .gesture(DragGesture(minimumDistance: 40).onEnded { v in
            if v.translation.width > 0, page < 2 { withAnimation { page += 1 } }
            if v.translation.width < 0, page > 0 { withAnimation { page -= 1 } }
        })
    }
}

struct LoginHome: View {
    @EnvironmentObject var store: Store
    @State private var selectedRole: Role?
    @State private var appeared = false
    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 18) {
                    ZStack {
                        LinearGradient(colors: [Color.black, Color(red:0.14,green:0.11,blue:0.04)],
                                       startPoint: .topLeading, endPoint: .bottomTrailing)
                        VStack(spacing: 10) {
                            NesrLogoView(size: 118)
                            Text("النسر للتوصيل").font(.system(size: 32, weight: .heavy)).foregroundColor(.white)
                            Text("لتوصيل الطلبات داخل المنصورة — سرعة .. ثقة .. أمان")
                                .font(.subheadline).foregroundColor(.white.opacity(0.8))
                            HStack(spacing: 8) {
                                Chip(text: "⚡ طلب فوري", color: Theme.gold)
                                Chip(text: "📍 GPS حي", color: Theme.gold)
                                Chip(text: "🏍️ أقرب طيّار", color: Theme.gold)
                            }
                            Text("🍔  🍟  🥤  🍕").font(.title3).padding(.top, 2)
                        }
                        .padding(.vertical, 34)
                    }
                    .clipShape(RoundedRectangle(cornerRadius: 28, style: .continuous))
                    .padding(.horizontal, 16).padding(.top, 10)

                    Text("ادخل على حسابك").font(.title3.bold()).foregroundColor(Theme.ink)
                        .frame(maxWidth: .infinity, alignment: .leading).padding(.horizontal, 20)

                    ForEach(Array(Role.allCases.enumerated()), id: \.element.id) { idx, role in
                        Button { selectedRole = role } label: {
                            Card {
                                HStack(spacing: 14) {
                                    ZStack {
                                        RoundedRectangle(cornerRadius: 16).fill(Theme.goldSoft)
                                            .frame(width: 56, height: 56)
                                        Text(role.icon).font(.system(size: 28))
                                    }
                                    VStack(alignment: .leading, spacing: 3) {
                                        Text("دخول \(role.title)").font(.headline).foregroundColor(Theme.ink)
                                        Text(role.subtitle).font(.subheadline).foregroundColor(Theme.muted)
                                    }
                                    Spacer()
                                    Image(systemName: "chevron.left").foregroundColor(Theme.muted)
                                }
                            }
                        }
                        .buttonStyle(.plain).padding(.horizontal, 16)
                        .opacity(appeared ? 1 : 0)
                        .offset(y: appeared ? 0 : 26)
                        .animation(.spring(response: 0.55, dampingFraction: 0.8)
                            .delay(Double(idx) * 0.09), value: appeared)
                    }
                    Text("نسخة تجريبية على الجهاز — البيانات التجريبية معلّمة، والنسخة الكاملة مربوطة بسيرفر PHP+MySQL.")
                        .font(.caption).foregroundColor(Theme.muted)
                        .multilineTextAlignment(.center).padding(.horizontal, 30).padding(.bottom, 24)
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
        VStack(spacing: 18) {
            ZStack {
                Circle().fill(Theme.goldSoft).frame(width: 92, height: 92)
                Text(role.icon).font(.system(size: 46))
            }.padding(.top, 26)
            Text("دخول \(role.title) \(role.icon)").font(.title2.bold()).foregroundColor(Theme.ink)
            Text(role.subtitle).font(.subheadline).foregroundColor(Theme.muted)

            if role == .shop {
                Picker("المحل", selection: $selectedId) {
                    ForEach(store.shops) { s in Text("\(s.name) · \(s.zone)").tag(s.id) }
                }.pickerStyle(.menu)
            }
            if role == .courier {
                Picker("الطيّار", selection: $selectedId) {
                    ForEach(store.couriers) { c in Text("\(c.name) · \(c.zone)").tag(c.id) }
                }.pickerStyle(.menu)
            }
            if role == .customer {
                TextField("رقم موبايلك", text: $phone)
                    .keyboardType(.phonePad).multilineTextAlignment(.center)
                    .font(.title3.bold()).padding(14).background(Theme.bg)
                    .clipShape(RoundedRectangle(cornerRadius: 16)).padding(.horizontal, 24)
            } else {
                SecureField("الرقم السري", text: $pin)
                    .keyboardType(.numberPad).multilineTextAlignment(.center)
                    .font(.title3.bold()).padding(14).background(Theme.bg)
                    .clipShape(RoundedRectangle(cornerRadius: 16)).padding(.horizontal, 24)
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

struct TopBar: View {
    @EnvironmentObject var store: Store
    var title: String
    var body: some View {
        HStack(spacing: 12) {
            EagleMark(size: 44)
            VStack(alignment: .leading, spacing: 1) {
                Text("النسر للتوصيل").font(.headline).foregroundColor(Theme.ink)
                Text(title).font(.caption).foregroundColor(Theme.muted)
            }
            Spacer()
            Button("خروج") { store.logout() }
                .font(.subheadline.bold()).foregroundColor(Theme.red)
                .padding(.horizontal, 14).padding(.vertical, 8)
                .background(Theme.red.opacity(0.1)).clipShape(Capsule())
        }
        .padding(.horizontal, 16).padding(.vertical, 10)
        .background(Color.white)
    }
}
