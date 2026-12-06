import XCTest

final class PlayerUITests: XCTestCase {
    private let app = XCUIApplication()

    override func setUpWithError() throws {
        continueAfterFailure = false
    }

    private func launchPlayer(vtuber: Bool = false) {
        app.launchArguments = ["-gesture-probe", vtuber ? "-vtuber-on" : "-vtuber-off"]
        app.launch()
    }

    private func element(_ label: String) -> XCUIElement {
        app.webViews.descendants(matching: .any).matching(NSPredicate(format: "label == %@", label)).firstMatch
    }

    private func waitForGesture(_ part: String) {
        let probe = app.webViews.descendants(matching: .any)
            .matching(NSPredicate(format: "label BEGINSWITH 'apricot-probe' AND label CONTAINS %@", part)).firstMatch
        XCTAssertTrue(probe.waitForExistence(timeout: 10), "Missing rendered gesture: \(part). \(app.debugDescription)")
    }

    private func capture(_ name: String) {
        let snapshot = XCTAttachment(screenshot: app.screenshot())
        snapshot.name = name
        snapshot.lifetime = .keepAlways
        add(snapshot)
    }

    func testSwitchBetweenWindowAndFullBody() throws {
        launchPlayer()
        waitForGesture("ready")
        let routes = app.segmentedControls["playerRoutes"]
        XCTAssertTrue(routes.buttons["杏栗小窗"].isSelected)
        capture("default-window")
        routes.buttons["全身 VTuber"].tap()

        let stage = element("蓝鲸女仆全身舞台")
        XCTAssertTrue(stage.waitForExistence(timeout: 15), app.debugDescription)
        XCTAssertTrue(routes.buttons["全身 VTuber"].isSelected)
        XCTAssertTrue(element("待机").waitForExistence(timeout: 15), app.debugDescription)
        capture("fullbody-stage")
        let bow = element("鞠躬")
        XCTAssertTrue(bow.waitForExistence(timeout: 5), app.debugDescription)
        let web = app.webViews.firstMatch
        for _ in 0..<3 where !bow.isHittable { web.swipeUp() }
        XCTAssertTrue(bow.isHittable, app.debugDescription)
        bow.tap()
        XCTAssertTrue(element("鞠躬中").exists, app.debugDescription)
        XCTAssertTrue(element("待机").waitForExistence(timeout: 5), app.debugDescription)

        let speak = element("口型示范")
        for _ in 0..<3 where !speak.isHittable { web.swipeUp() }
        XCTAssertTrue(speak.isHittable, app.debugDescription)
        speak.tap()
        XCTAssertTrue(element("说话中").waitForExistence(timeout: 3), app.debugDescription)
        XCTAssertTrue(element("你好呀，我是蓝鲸。今天也很高兴见到你。").exists)
        XCTAssertTrue(element("待机").waitForExistence(timeout: 8), app.debugDescription)
        let mouthProbe = web.descendants(matching: .any)
            .matching(NSPredicate(format: "label BEGINSWITH 'fullbody-probe' AND label ENDSWITH 'rms-open closed'")).firstMatch
        XCTAssertTrue(mouthProbe.waitForExistence(timeout: 3), app.debugDescription)
        print(mouthProbe.label)

        routes.buttons["杏栗小窗"].tap()
        waitForGesture("ready")
        XCTAssertTrue(element("杏栗趴在窗沿，双手扶住窗沿").exists)
        XCTAssertTrue(routes.buttons["杏栗小窗"].isSelected)
    }

    func testRealTouchesAndLayerPlayback() throws {
        launchPlayer()
        let portrait = element("杏栗趴在窗沿，双手扶住窗沿")
        XCTAssertTrue(portrait.waitForExistence(timeout: 25), app.debugDescription)
        waitForGesture("ready")
        capture("01-合成静息")
        let strokes: [(zone: String, x: CGFloat, y: CGFloat, dx: CGFloat)] = [
            ("head", 0.48, 0.31, 0.14),
            ("left", 0.39, 0.67, 0.12),
            ("right", 0.63, 0.67, -0.12),
        ]
        for stroke in strokes {
            let point = portrait.coordinate(withNormalizedOffset: CGVector(dx: stroke.x, dy: stroke.y))
            let end = portrait.coordinate(withNormalizedOffset: CGVector(dx: stroke.x + stroke.dx, dy: stroke.y))
            print("apricot-stroke-begin \(stroke.zone) \(Date().timeIntervalSince1970) \(portrait.frame)")
            point.press(forDuration: 0.5, thenDragTo: end, withVelocity: .slow, thenHoldForDuration: 0.55)
            waitForGesture(stroke.zone + "-press")
            waitForGesture(stroke.zone + "-drag")
            waitForGesture(stroke.zone + "-restored")
            print("apricot-stroke-end \(stroke.zone) \(Date().timeIntervalSince1970)")
        }
        for (title, description) in [("头发", "杏栗的头发图层"), ("脸部", "杏栗的脸部和五官图层")] {
            let control = element(title)
            XCTAssertTrue(control.exists, app.debugDescription)
            control.tap()
            XCTAssertTrue(element(description).waitForExistence(timeout: 5))
            capture(title + "单层")
        }
        element("合成").tap()
        XCTAssertTrue(portrait.waitForExistence(timeout: 5))
        element("播放").tap()
        let pause = element("暂停")
        XCTAssertTrue(pause.waitForExistence(timeout: 4))
        pause.tap()
        XCTAssertTrue(element("播放").waitForExistence(timeout: 4))
        element("复位到静息").tap()
        capture("04-松手回位")
    }

    func testAutonomousMotionOnlyWhenEnabled() throws {
        // Compare decoded portrait pixels. Screenshot-file metadata and host UI
        // are outside this test. The same test includes the static control.
        for enabled in [false, true] {
            launchPlayer(vtuber: enabled)
            waitForGesture("ready")
            let portrait = element("杏栗趴在窗沿，双手扶住窗沿")
            func pixels() throws -> Data {
                let data = try XCTUnwrap(portrait.screenshot().image.cgImage?.dataProvider?.data)
                return data as Data
            }
            let first = try pixels()
            var changed = false
            for _ in 0..<6 {
                Thread.sleep(forTimeInterval: 0.26)
                if try pixels() != first { changed = true; break }
            }
            XCTAssertEqual(changed, enabled, "Unexpected autonomous portrait movement")
            app.terminate()
        }
    }

    func testPartsPortraitIdlesAndCanHoldStill() throws {
        app.launch()
        let web = app.webViews.firstMatch
        let link = web.links["用鼠标沿脸颊揉到下巴，查看分部位骨骼"]
        XCTAssertTrue(link.waitForExistence(timeout: 30))
        link.tap()
        let portrait = element("杏栗分层动画")
        let toggle = element("待机动作")
        XCTAssertTrue(toggle.waitForExistence(timeout: 20))

        func scrollTo(_ target: XCUIElement, below: Bool) {
            // The portrait owns drag gestures. Scroll in the page margin.
            for _ in 0..<6 where !target.isHittable {
                let start = web.coordinate(withNormalizedOffset: CGVector(dx: 0.02, dy: below ? 0.90 : 0.24))
                let end = web.coordinate(withNormalizedOffset: CGVector(dx: 0.02, dy: below ? 0.24 : 0.90))
                start.press(forDuration: 0.08, thenDragTo: end)
            }
            XCTAssertTrue(target.isHittable)
        }
        func portraitMoves() throws -> Bool {
            scrollTo(portrait, below: false)
            Thread.sleep(forTimeInterval: 0.6)
            func pixels() throws -> Data {
                let data = try XCTUnwrap(portrait.screenshot().image.cgImage?.dataProvider?.data)
                return data as Data
            }
            let first = try pixels()
            for _ in 0..<8 {
                Thread.sleep(forTimeInterval: 0.3)
                if try pixels() != first { return true }
            }
            return false
        }
        XCTAssertTrue(try portraitMoves(), "The offline portrait should come to life on entry")
        scrollTo(toggle, below: true)
        toggle.tap()
        XCTAssertFalse(try portraitMoves(), "The portrait should settle after idle motion is disabled")
        scrollTo(toggle, below: true)
        toggle.tap()
        XCTAssertTrue(try portraitMoves(), "Idle motion should resume after enabling it")
    }

    func testBundledComparisonPlays() throws {
        launchPlayer()
        waitForGesture("ready")
        let web = app.webViews.firstMatch
        let summary = element("看头发与脸部分层前后的原速对照")
        for _ in 0..<4 where !summary.isHittable { web.swipeUp() }
        XCTAssertTrue(summary.isHittable, app.debugDescription)
        summary.tap()
        let movie = web.descendants(matching: .any)
            .matching(NSPredicate(format: "label BEGINSWITH %@", "相同触摸轨迹下，头发与脸部分层前后的角色及发梢局部对照")).firstMatch
        XCTAssertTrue(movie.waitForExistence(timeout: 5), app.debugDescription)
        if !movie.isHittable { web.swipeUp() }
        movie.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap()
        waitForGesture("movie-decoded")
    }
}
