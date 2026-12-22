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
            DispatchQueue.main.asyncAfter(deadline: .now() + 1.6) { splashDone = true }
        }
    }
}

struct SplashView: View {
    @State private var scale: CGFloat = 0.7
    @State private var opacity: Double = 0
    var body: some View {
        ZStack {
            LinearGradient(colors: [Theme.navy, Theme.navy2], startPoint: .top, endPoint: .bottom)
                .ignoresSafeArea()
            VStack(spacing: 16) {
                Text("🦅").font(.system(size: 92))
                    .scaleEffect(scale)
                Text("النسر للتوصيل").font(.system(size: 38, weight: .heavy)).foregroundColor(.white)
                Text("AL-NESR · DAKAHLIA").font(.caption.bold()).tracking(4).foregroundColor(Theme.gold)
                Text("توصيل داخل الدقهلية — طلبك بيتحرك قدام عينك")
                    .font(.subheadline).foregroundColor(.white.opacity(0.75))
                HStack(spacing: 14) {
                    Text("🏪"); Text("←").foregroundColor(Theme.gold)
                    Text("🏍️"); Text("←").foregroundColor(Theme.gold)
                    Text("🏠")
                }
                .font(.title2).padding(.top, 10)
            }
            .opacity(opacity)
        }
        .onAppear {
            withAnimation(.spring(response: 0.7, dampingFraction: 0.65)) { scale = 1 }
            withAnimation(.easeOut(duration: 0.7)) { opacity = 1 }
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
    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 18) {
                    ZStack {
                        LinearGradient(colors: [Theme.navy, Theme.navy2],
                                       startPoint: .topLeading, endPoint: .bottomTrailing)
                        VStack(spacing: 10) {
                            EagleMark(size: 72)
                            Text("النسر للتوصيل").font(.system(size: 32, weight: .heavy)).foregroundColor(.white)
                            Text("توصيل داخل الدقهلية — المنصورة وكل مراكزها")
                                .font(.subheadline).foregroundColor(.white.opacity(0.8))
                            HStack(spacing: 8) {
                                Chip(text: "⚡ طلب فوري", color: Theme.gold)
                                Chip(text: "📍 GPS حي", color: Theme.gold)
                                Chip(text: "🏍️ أقرب طيّار", color: Theme.gold)
                            }
                        }
                        .padding(.vertical, 34)
                    }
                    .clipShape(RoundedRectangle(cornerRadius: 28, style: .continuous))
                    .padding(.horizontal, 16).padding(.top, 10)

                    Text("ادخل على حسابك").font(.title3.bold()).foregroundColor(Theme.ink)
                        .frame(maxWidth: .infinity, alignment: .leading).padding(.horizontal, 20)

                    ForEach(Role.allCases) { role in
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
                    }
                    Text("نسخة تجريبية على الجهاز — البيانات التجريبية معلّمة، والنسخة الكاملة مربوطة بسيرفر PHP+MySQL.")
                        .font(.caption).foregroundColor(Theme.muted)
                        .multilineTextAlignment(.center).padding(.horizontal, 30).padding(.bottom, 24)
                }
            }
            .background(Theme.bg)
            .navigationBarHidden(true)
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
            EagleMark(size: 64).padding(.top, 26)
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
