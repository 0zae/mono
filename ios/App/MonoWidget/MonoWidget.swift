import WidgetKit
import SwiftUI

// Mono 위젯: 누르면 바로 기록(또는 스캔)으로 가는 버튼 위젯
//  A · 주황 한 칸 (작은 크기)   C · 첫 화면 축소판 (중간 크기)   D · 잠금 화면
//  - 홈 화면 '기본': 흰 유리판 (빛 + 유리 테두리) 위에 주황 로고·버튼
//    (iOS는 기본 모드에서 진짜 리퀴드 글라스 배경을 주는 API가 없어서, 유리 느낌을 직접 그림)
//  - 홈 화면 '투명·색조': iOS가 바탕을 빼고 진짜 유리로 그려 줌 → 로고·버튼만 남게 맞춤
//  누르면 mono://quick (입력칸) / mono://scan (영수증 스캔)

private let monoOrange = Color(red: 1, green: 90/255, blue: 46/255)
private let quickURL = URL(string: "mono://quick")!
private let scanURL = URL(string: "mono://scan")!

struct MonoEntry: TimelineEntry { let date: Date }

struct StaticProvider: TimelineProvider {
    func placeholder(in context: Context) -> MonoEntry { MonoEntry(date: .now) }
    func getSnapshot(in context: Context, completion: @escaping (MonoEntry) -> Void) { completion(placeholder(in: context)) }
    func getTimeline(in context: Context, completion: @escaping (Timeline<MonoEntry>) -> Void) {
        completion(Timeline(entries: [placeholder(in: context)], policy: .never)) // 버튼이라 다시 그릴 필요 없음
    }
}

// ---------- 흰 유리판: 위젯 바탕 ----------
// 아주 옅은 웜화이트 + 왼쪽 위 빛 + 위쪽 반사광 + 가장자리 유리 테두리 (다크 모드는 어두운 유리)
struct WhiteGlass: View {
    @Environment(\.colorScheme) var scheme
    var body: some View {
        let dark = scheme == .dark
        ZStack {
            LinearGradient(colors: dark
                           ? [Color(red: 0.20, green: 0.19, blue: 0.19), Color(red: 0.13, green: 0.12, blue: 0.12)]
                           : [Color(red: 1, green: 1, blue: 1), Color(red: 0.95, green: 0.945, blue: 0.94)],
                           startPoint: .topLeading, endPoint: .bottomTrailing)
            // 왼쪽 위 빛 번짐
            RadialGradient(colors: [.white.opacity(dark ? 0.08 : 0.9), .clear], center: .init(x: 0.12, y: 0), startRadius: 0, endRadius: 180)
            // 유리 테두리: 위·왼쪽은 밝게, 아래·오른쪽은 살짝 어둡게
            ContainerRelativeShape()
                .strokeBorder(LinearGradient(colors: dark ? [.white.opacity(0.28), .white.opacity(0.04), .white.opacity(0.12)]
                                                          : [.white, .black.opacity(0.03), .black.opacity(0.08)],
                                             startPoint: .topLeading, endPoint: .bottomTrailing), lineWidth: 1.2)
        }
    }
}

// 판 위의 작은 유리 (입력창·버튼): 살짝 들어간 유리 + 테두리
struct GlassChip<S: InsettableShape>: View {
    let shape: S
    @Environment(\.colorScheme) var scheme
    var body: some View {
        let dark = scheme == .dark
        shape.fill(dark ? Color.white.opacity(0.08) : Color.black.opacity(0.045))
            .overlay(shape.strokeBorder(LinearGradient(colors: dark ? [.white.opacity(0.22), .white.opacity(0.05)]
                                                                    : [.black.opacity(0.06), .white.opacity(0.9)],
                                                       startPoint: .top, endPoint: .bottom), lineWidth: 1))
    }
}
// 앱 입력창 왼쪽의 '펜 + 밑줄' 아이콘 (24×24 기준)
struct PenIcon: Shape {
    func path(in r: CGRect) -> Path {
        let k = min(r.width, r.height) / 24
        func p(_ x: CGFloat, _ y: CGFloat) -> CGPoint { CGPoint(x: r.minX + x * k, y: r.minY + y * k) }
        var path = Path()
        path.move(to: p(12, 20)); path.addLine(to: p(20, 20)) // 밑줄
        // 펜: 둥근 머리 → 몸통 → 뾰족한 끝
        path.move(to: p(15.5, 4.5))
        path.addArc(center: p(17, 6), radius: 2.1 * k, startAngle: .degrees(225), endAngle: .degrees(45), clockwise: false)
        path.addLine(to: p(8, 18)); path.addLine(to: p(4, 19)); path.addLine(to: p(5, 15)); path.closeSubpath()
        return path
    }
}

// 앱 입력창 오른쪽의 스캔 아이콘과 같은 모양 (네 귀퉁이 틀 + 글줄 세 개, 21×21 기준)
struct ScanIcon: Shape {
    func path(in r: CGRect) -> Path {
        let k = min(r.width, r.height) / 21
        func p(_ x: CGFloat, _ y: CGFloat) -> CGPoint { CGPoint(x: r.minX + x * k, y: r.minY + y * k) }
        var path = Path()
        // 귀퉁이 네 개 (모서리 반지름 2.5)
        path.move(to: p(2, 7)); path.addLine(to: p(2, 4.5)); path.addArc(tangent1End: p(2, 2), tangent2End: p(4.5, 2), radius: 2.5 * k); path.addLine(to: p(7, 2))
        path.move(to: p(14, 2)); path.addLine(to: p(16.5, 2)); path.addArc(tangent1End: p(19, 2), tangent2End: p(19, 4.5), radius: 2.5 * k); path.addLine(to: p(19, 7))
        path.move(to: p(19, 14)); path.addLine(to: p(19, 16.5)); path.addArc(tangent1End: p(19, 19), tangent2End: p(16.5, 19), radius: 2.5 * k); path.addLine(to: p(14, 19))
        path.move(to: p(7, 19)); path.addLine(to: p(4.5, 19)); path.addArc(tangent1End: p(2, 19), tangent2End: p(2, 16.5), radius: 2.5 * k); path.addLine(to: p(2, 14))
        // 글줄 세 개
        path.move(to: p(6.5, 8)); path.addLine(to: p(14.5, 8))
        path.move(to: p(6.5, 10.5)); path.addLine(to: p(14.5, 10.5))
        path.move(to: p(6.5, 13)); path.addLine(to: p(11.5, 13))
        return path
    }
}


// ---------- A · 주황 한 칸 ----------
struct QuickTileView: View {
    @Environment(\.widgetRenderingMode) var mode
    var body: some View {
        let full = mode == .fullColor
        // 주황 로고는 왼쪽 위(가로의 2/3 이하), 오른쪽 아래 펜 유리 버튼
        ZStack(alignment: .bottomTrailing) {
            Image("LogoGlyph").resizable().scaledToFit()
                .foregroundStyle(full ? monoOrange : .primary).widgetAccentable()
                .containerRelativeFrame(.horizontal) { w, _ in w * 0.62 }
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
            ZStack {
                if full { GlassChip(shape: Circle()) } else { Circle().fill(.primary.opacity(0.15)) }
                PenIcon().stroke(style: StrokeStyle(lineWidth: 1.5, lineCap: .round, lineJoin: .round))
                    .foregroundStyle(full ? monoOrange : .primary).widgetAccentable()
                    .frame(width: 17, height: 17)
            }
            .frame(width: 38, height: 38)
            .accessibilityLabel("기록하기")
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .containerBackground(for: .widget) { WhiteGlass() }
        .widgetURL(quickURL)
    }
}

// ---------- C · 첫 화면 축소판 ----------
struct HomeBarView: View {
    @Environment(\.widgetRenderingMode) var mode
    var body: some View {
        let full = mode == .fullColor
        let ink: AnyShapeStyle = full ? AnyShapeStyle(monoOrange) : AnyShapeStyle(.primary)
        VStack(spacing: 14) {
            // 앱 첫 화면과 같은 로고 (흰 판 위에 주황, 투명·색조 모드에서는 iOS 색으로)
            Image("LogoGlyph").resizable().scaledToFit()
                .foregroundStyle(ink).widgetAccentable()
                .frame(height: 28) // 손글씨 로고는 키가 커서 28 (폭은 예전 워드마크와 비슷)
            HStack(spacing: 8) {
                Link(destination: quickURL) {
                    HStack(spacing: 8) {
                        PenIcon() // 앱 입력창과 같은 '펜 + 밑줄' 아이콘
                            .stroke(style: StrokeStyle(lineWidth: 1.5, lineCap: .round, lineJoin: .round))
                            .frame(width: 18, height: 18)
                        Text("기록하기")
                        Spacer(minLength: 0)
                    }
                    .foregroundStyle(.secondary)
                    .font(.system(size: 15, weight: .medium))
                    .frame(maxHeight: .infinity)
                }
                Link(destination: scanURL) {
                    ScanIcon()
                        .stroke(style: StrokeStyle(lineWidth: 1.5, lineCap: .round, lineJoin: .round))
                        .foregroundStyle(ink).widgetAccentable()
                        .frame(width: 21, height: 21)
                        .frame(width: 36, height: 36)
                }
            }
            .padding(.leading, 14).padding(.trailing, 4)
            .frame(height: 44)
            .background {
                if full { GlassChip(shape: Capsule()) } else { Capsule().fill(Color(.tertiarySystemFill)) }
            }
        }
        .containerBackground(for: .widget) { WhiteGlass() }
        .widgetURL(quickURL)
    }
}

// ---------- D · 잠금 화면 (iOS가 잠금 화면 한 가지 색으로 그림) ----------
// 글자 없이 로고만: 원형은 m, 사각형은 mono 워드마크, 한 줄은 'mono'. 누르면 바로 기록
// solid=false (A): iOS 반투명 판 위에 흰 로고 / solid=true (C): 밝은 판에 로고를 뚫어서 더 또렷하게
struct LockView: View {
    @Environment(\.widgetFamily) var family
    var solid = false
    var body: some View {
        Group {
            switch family {
            case .accessoryCircular:
                badge(Circle(), logo: "LogoM", inset: 15) // m이 거의 정사각형이라 원 안에 여유 있게
            case .accessoryRectangular:
                badge(RoundedRectangle(cornerRadius: 14, style: .continuous), logo: "LogoGlyph", inset: 11) // 판 높이에 맞춰지는 로고라 여백을 줄여 크게
            default:
                Text("mono").font(.system(size: 15, weight: .heavy))
            }
        }
        .containerBackground(.clear, for: .widget)
        .widgetURL(quickURL)
    }
    // 판 + 로고. 반전(C)은 판을 칠하고 로고 자리를 비워(뚫어) 배경화면이 비치게 한다
    @ViewBuilder func badge<S: Shape>(_ shape: S, logo: String, inset: CGFloat) -> some View {
        let mark = Image(logo).resizable().scaledToFit().padding(inset)
        if solid {
            ZStack {
                shape.fill(.white)
                mark.blendMode(.destinationOut)
            }
            .compositingGroup()
            .widgetAccentable()
        } else {
            ZStack {
                AccessoryWidgetBackground().clipShape(shape)
                mark.foregroundStyle(.white).widgetAccentable()
            }
        }
    }
}


struct QuickTileWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "MonoQuickTile", provider: StaticProvider()) { _ in QuickTileView() }
            .configurationDisplayName("기록하기")
            .description("누르면 바로 기록해요.")
            .supportedFamilies([.systemSmall])
    }
}

struct HomeBarWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "MonoHomeBar", provider: StaticProvider()) { _ in HomeBarView() }
            .configurationDisplayName("기록하기")
            .description("입력창을 누르면 기록, 오른쪽은 영수증 스캔.")
            .supportedFamilies([.systemMedium])
    }
}

struct LockWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "MonoLock", provider: StaticProvider()) { _ in LockView() }
            .configurationDisplayName("Mono")
            .description("반투명")
            .supportedFamilies([.accessoryCircular, .accessoryRectangular, .accessoryInline])
    }
}

struct LockSolidWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "MonoLockSolid", provider: StaticProvider()) { _ in LockView(solid: true) }
            .configurationDisplayName("Mono")
            .description("꽉 찬")
            .supportedFamilies([.accessoryCircular, .accessoryRectangular])
    }
}

@main
struct MonoWidgets: WidgetBundle {
    var body: some Widget {
        QuickTileWidget()
        HomeBarWidget()
        LockWidget()
        LockSolidWidget()
    }
}
