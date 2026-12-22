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

// MARK: - Login (premium black + gold)

struct LoginHome: View {
    @EnvironmentObject var store: Store
    @State private var selectedRole: Role?
    @State private var appeared = false
    var body: some View {
        NavigationStack {
            ZStack {
                LinearGradient(colors: [Color(red: 0.10, green: 0.08, blue: 0.03),
                                        .black, .black],
                               startPoint: .top, endPoint: .bottom)
                    .ignoresSafeArea()
                Circle().fill(Theme.gold.opacity(0.20))
                    .frame(width: 330, height: 330).blur(radius: 80)
                    .offset(y: -300)
                ScrollView(showsIndicators: false) {
                    VStack(spacing: 14) {
                        NesrLogoView(size: 148)
                            .shadow(color: Theme.gold.opacity(0.45), radius: 28, y: 8)
                            .scaleEffect(appeared ? 1 : 0.82)
                            .opacity(appeared ? 1 : 0)
                            .animation(.spring(response: 0.7, dampingFraction: 0.75), value: appeared)
                            .padding(.top, 26)
                        Text("النسر للتوصيل")
                            .font(.system(size: 36, weight: .heavy)).foregroundColor(.white)
                        Text("لتوصيل الطلبات داخل المنصورة")
                            .font(.subheadline).foregroundColor(.white.opacity(0.72))
                        HStack(spacing: 8) {
                            Capsule().fill(Theme.goldGradient).frame(width: 34, height: 2)
                            Text("سرعة .. ثقة .. أمان")
                                .font(.caption.bold()).tracking(2).foregroundColor(Theme.goldBright)
                            Capsule().fill(Theme.goldGradient).frame(width: 34, height: 2)
                        }
                        .padding(.bottom, 10)

                        ForEach(Array(Role.allCases.enumerated()), id: \.element.id) { idx, role in
                            Button {
                                UIImpactFeedbackGenerator(style: .light).impactOccurred()
                                selectedRole = role
                            } label: {
                                HStack(spacing: 14) {
                                    ZStack {
                                        Circle().fill(Theme.goldGradient)
                                            .frame(width: 54, height: 54)
                                        Text(role.icon).font(.system(size: 26))
                                    }
                                    VStack(alignment: .leading, spacing: 3) {
                                        Text("دخول \(role.title)")
                                            .font(.headline).foregroundColor(.white)
                                        Text(role.subtitle)
                                            .font(.subheadline).foregroundColor(.white.opacity(0.62))
                                            .multilineTextAlignment(.leading)
                                    }
                                    Spacer()
                                    Image(systemName: "chevron.left")
                                        .foregroundColor(Theme.goldBright)
                                        .font(.subheadline.bold())
                                }
                                .padding(15)
                                .background(Color.white.opacity(0.07))
                                .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
                                .overlay(RoundedRectangle(cornerRadius: 22, style: .continuous)
                                    .stroke(Theme.gold.opacity(0.38), lineWidth: 1))
                            }
                            .buttonStyle(.plain)
                            .opacity(appeared ? 1 : 0)
                            .offset(y: appeared ? 0 : 26)
                            .animation(.spring(response: 0.55, dampingFraction: 0.82)
                                .delay(0.12 + Double(idx) * 0.09), value: appeared)
                        }

                        Text("نسخة تجريبية على الجهاز — الأرقام التجريبية معلّمة جوه كل دخول.")
                            .font(.caption).foregroundColor(.white.opacity(0.42))
                            .multilineTextAlignment(.center)
                            .padding(.top, 8).padding(.bottom, 26)
                    }
                    .padding(.horizontal, 18)
                }
            }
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
        ZStack {
            LinearGradient(colors: [Color(red: 0.10, green: 0.08, blue: 0.03), .black],
                           startPoint: .top, endPoint: .bottom)
                .ignoresSafeArea()
            VStack(spacing: 16) {
                NesrLogoView(size: 92)
                    .shadow(color: Theme.gold.opacity(0.4), radius: 20, y: 6)
                    .padding(.top, 30)
                VStack(spacing: 4) {
                    Text("دخول \(role.title) \(role.icon)")
                        .font(.title2.bold()).foregroundColor(.white)
                    Text(role.subtitle)
                        .font(.subheadline).foregroundColor(.white.opacity(0.65))
                        .multilineTextAlignment(.center)
                }
                .padding(.horizontal, 24)

                if role == .shop {
                    Picker("المحل", selection: $selectedId) {
                        ForEach(store.shops) { s in Text("\(s.name) · \(s.zone)").tag(s.id) }
                    }.pickerStyle(.menu).tint(Theme.goldBright)
                }
                if role == .courier {
                    Picker("الطيّار", selection: $selectedId) {
                        ForEach(store.couriers) { c in Text("\(c.name) · \(c.zone)").tag(c.id) }
                    }.pickerStyle(.menu).tint(Theme.goldBright)
                }
                if role == .customer {
                    TextField("رقم موبايلك", text: $phone)
                        .keyboardType(.phonePad).multilineTextAlignment(.center)
                        .font(.title3.bold()).foregroundColor(.white).padding(15)
                        .background(Color.white.opacity(0.08))
                        .clipShape(RoundedRectangle(cornerRadius: 16))
                        .overlay(RoundedRectangle(cornerRadius: 16)
                            .stroke(Theme.gold.opacity(0.45), lineWidth: 1))
                        .padding(.horizontal, 24)
                } else {
                    SecureField("الرقم السري", text: $pin)
                        .keyboardType(.numberPad).multilineTextAlignment(.center)
                        .font(.title3.bold()).foregroundColor(.white).padding(15)
                        .background(Color.white.opacity(0.08))
                        .clipShape(RoundedRectangle(cornerRadius: 16))
                        .overlay(RoundedRectangle(cornerRadius: 16)
                            .stroke(Theme.gold.opacity(0.45), lineWidth: 1))
                        .padding(.horizontal, 24)
                    Text(role == .admin ? "تجريبي: 123456" : role == .shop ? "تجريبي: 1111" : "تجريبي: 2222")
                        .font(.caption).foregroundColor(.white.opacity(0.5))
                }
                if !error.isEmpty {
                    Text(error).font(.subheadline.bold())
                        .foregroundColor(Color(red: 1, green: 0.45, blue: 0.45))
                }
                GoldButton(title: "دخول 🦅") {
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
        }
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
