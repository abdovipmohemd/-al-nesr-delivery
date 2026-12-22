import SwiftUI
import UIKit

struct ContentView: View {
    @EnvironmentObject var store: Store
    @State private var splashDone = false

    var body: some View {
        ZStack {
            Theme.bg.ignoresSafeArea()
            if !splashDone {
                IntroVideoView { finishSplash() }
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
        }
    }
    private func finishSplash() {
        guard !splashDone else { return }
        withAnimation(.easeInOut(duration: 0.45)) { splashDone = true }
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
