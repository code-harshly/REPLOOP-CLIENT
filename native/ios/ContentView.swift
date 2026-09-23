import SwiftUI

@main
struct ReploopApp: App {
    var body: some Scene {
        WindowGroup {
            ContentView()
                .preferredColorScheme(.dark)
        }
    }
}

struct ContentView: View {
    @State private var selectedTab = 0
    @State private var user = User(
        id: "user_01",
        email: "athlete@reploop.app",
        name: "Alex Mercer",
        dob: "1998-06-12",
        sex: "male",
        heightCm: 182.0,
        weightKg: 84.0
    )

    var body: some View {
        TabView(selection: $selectedTab) {
            HomeWorkoutView()
                .tabItem {
                    Label("Home", systemImage: "house.fill")
                }
                .tag(0)

            WorkoutListView()
                .tabItem {
                    Label("Workout", systemImage: "dumbbell.fill")
                }
                .tag(1)

            DietTrackingView(user: user)
                .tabItem {
                    Label("Diet", systemImage: "fork.knife")
                }
                .tag(2)
        }
        .tint(.white)
    }
}

struct HomeWorkoutView: View {
    var body: some View {
        NavigationStack {
            ZStack {
                Color(red: 0.05, green: 0.05, blue: 0.06).ignoresSafeArea()
                
                ScrollView {
                    VStack(alignment: .leading, spacing: 20) {
                        VStack(alignment: .leading, spacing: 4) {
                            Text("REPLOOP")
                                .font(.system(size: 14, weight: .black))
                                .tracking(3)
                                .foregroundColor(.gray)
                            Text("Welcome back, Alex")
                                .font(.system(size: 24, weight: .bold))
                                .foregroundColor(.white)
                        }
                        .padding(.top, 10)

                        // Quick action card
                        VStack(alignment: .leading, spacing: 12) {
                            Text("READY TO TRAIN?")
                                .font(.system(size: 12, weight: .bold))
                                .foregroundColor(.gray)
                            
                            Button(action: {}) {
                                HStack {
                                    Image(systemName: "play.fill")
                                    Text("Start Freestyle Workout")
                                        .fontWeight(.bold)
                                }
                                .frame(maxWidth: .infinity)
                                .frame(height: 52)
                                .background(Color.white)
                                .foregroundColor(.black)
                                .cornerRadius(12)
                            }
                        }
                        .padding()
                        .background(Color(red: 0.09, green: 0.1, blue: 0.11))
                        .cornerRadius(16)
                        .overlay(
                            RoundedRectangle(cornerRadius: 16)
                                .stroke(Color.white.opacity(0.1), lineWidth: 1)
                        )
                    }
                    .padding()
                }
            }
            .navigationTitle("Dashboard")
        }
    }
}

struct WorkoutListView: View {
    let templates = [
        WorkoutTemplate(id: "1", name: "Push (Chest, Delts, Triceps)", notes: "Bench press, incline DB, lateral raises"),
        WorkoutTemplate(id: "2", name: "Pull (Back & Biceps)", notes: "Barbell deadlifts, weighted pullups, curls"),
        WorkoutTemplate(id: "3", name: "Legs (Quads, Hamstrings)", notes: "Back squats, Romanian deadlifts, calf raises")
    ]

    var body: some View {
        NavigationStack {
            ZStack {
                Color(red: 0.05, green: 0.05, blue: 0.06).ignoresSafeArea()

                ScrollView {
                    VStack(alignment: .leading, spacing: 16) {
                        ForEach(templates) { template in
                            VStack(alignment: .leading, spacing: 8) {
                                HStack {
                                    Text(template.name)
                                        .font(.system(size: 16, weight: .bold))
                                        .foregroundColor(.white)
                                    Spacer()
                                    Text("START")
                                        .font(.system(size: 12, weight: .bold))
                                        .foregroundColor(.white)
                                        .padding(.horizontal, 10)
                                        .padding(.vertical, 5)
                                        .background(Color.white.opacity(0.15))
                                        .cornerRadius(8)
                                }
                                if !template.notes.isEmpty {
                                    Text(template.notes)
                                        .font(.system(size: 13))
                                        .foregroundColor(.gray)
                                }
                            }
                            .padding()
                            .background(Color(red: 0.09, green: 0.1, blue: 0.11))
                            .cornerRadius(16)
                            .overlay(
                                RoundedRectangle(cornerRadius: 16)
                                    .stroke(Color.white.opacity(0.1), lineWidth: 1)
                            )
                        }
                    }
                    .padding()
                }
            }
            .navigationTitle("Routines")
        }
    }
}

struct DietTrackingView: View {
    let user: User
    let targets: DietTargets

    init(user: User) {
        self.user = user
        self.targets = Calculations.calculateDietTargets(
            weightKg: user.weightKg,
            heightCm: user.heightCm,
            age: 26,
            sex: user.sex,
            activityLevel: 3,
            goal: "fat_loss"
        )
    }

    var body: some View {
        NavigationStack {
            ZStack {
                Color(red: 0.05, green: 0.05, blue: 0.06).ignoresSafeArea()

                ScrollView {
                    VStack(alignment: .leading, spacing: 16) {
                        VStack(alignment: .leading, spacing: 12) {
                            HStack {
                                Text("DAILY TARGET")
                                    .font(.system(size: 12, weight: .bold))
                                    .foregroundColor(.gray)
                                Spacer()
                                Text("\(targets.targetKcal) kcal")
                                    .font(.system(size: 16, weight: .bold))
                                    .foregroundColor(.white)
                            }

                            HStack(spacing: 12) {
                                MacroBox(label: "Protein", val: "\(targets.proteinG)g")
                                MacroBox(label: "Carbs", val: "\(targets.carbsG)g")
                                MacroBox(label: "Fat", val: "\(targets.fatG)g")
                            }
                        }
                        .padding()
                        .background(Color(red: 0.09, green: 0.1, blue: 0.11))
                        .cornerRadius(16)
                        .overlay(
                            RoundedRectangle(cornerRadius: 16)
                                .stroke(Color.white.opacity(0.1), lineWidth: 1)
                        )
                    }
                    .padding()
                }
            }
            .navigationTitle("Nutrition")
        }
    }
}

struct MacroBox: View {
    let label: String
    let val: String

    var body: some View {
        VStack(spacing: 4) {
            Text(label.uppercased())
                .font(.system(size: 10, weight: .bold))
                .foregroundColor(.gray)
            Text(val)
                .font(.system(size: 15, weight: .bold))
                .foregroundColor(.white)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 10)
        .background(Color.white.opacity(0.05))
        .cornerRadius(10)
    }
}
