import React, { useMemo, useRef, useState, useEffect, useCallback } from "react";
import {
  SafeAreaView,
  View,
  Image,
  StyleSheet,
  useWindowDimensions,
  PanResponder,
  Text,
  Animated,
} from "react-native";
import Svg, { Line } from "react-native-svg";
import { Audio } from "expo-av";

// ─── Pages ───────────────────────────────────────────────────────────────────
const ALL_PAGES = [
  [
    { id: "dog",      image: require("./assets/animals/dog.png") },
    { id: "cat",      image: require("./assets/animals/cat.png") },
    { id: "rabbit",   image: require("./assets/animals/rabbit.png") },
  ],
  [
    { id: "frog",     image: require("./assets/animals/frog.png") },
    { id: "lion",     image: require("./assets/animals/lion.png") },
    { id: "elephant", image: require("./assets/animals/elephant.png") },
  ],
  [
    { id: "bear",     image: require("./assets/animals/bear.png") },
    { id: "duck",     image: require("./assets/animals/duck.png") },
    { id: "horse",    image: require("./assets/animals/horse.png") },
  ],
  [
    { id: "monkey",   image: require("./assets/animals/monkey.png") },
    { id: "penguin",  image: require("./assets/animals/penguin.png") },
    { id: "tiger",    image: require("./assets/animals/tiger.png") },
  ],
  [
    { id: "cow",      image: require("./assets/animals/cow.png") },
    { id: "sheep",    image: require("./assets/animals/sheep.png") },
    { id: "pig",      image: require("./assets/animals/pig.png") },
  ],
];

function shuffle(arr) {
  return [...arr].sort(() => Math.random() - 0.5);
}

// ─── Star particle (5× bigger: sizes 80–140) ─────────────────────────────────
const STAR_COLORS = ["#FFD700", "#FF9EC8", "#74C0FC", "#A8E6CF", "#FF6B6B", "#FFB347", "#C77DFF"];
const STAR_SIZES  = [80, 90, 100, 110, 120, 130, 140];

function StarParticle({ startX, delay, screenHeight }) {
  const translateY = useRef(new Animated.Value(-120)).current;
  const translateX = useRef(new Animated.Value(0)).current;
  const opacity    = useRef(new Animated.Value(0)).current;
  const rotate     = useRef(new Animated.Value(0)).current;

  // Pick random values once at creation, not on every render
  const color    = useRef(STAR_COLORS[Math.floor(Math.random() * STAR_COLORS.length)]).current;
  const fontSize = useRef(STAR_SIZES[Math.floor(Math.random() * STAR_SIZES.length)]).current;
  const drift    = useRef((Math.random() - 0.5) * 100).current;
  const duration = useRef(1200 + Math.random() * 600).current;

  useEffect(() => {
    Animated.sequence([
      Animated.delay(delay),
      Animated.parallel([
        Animated.timing(opacity,    { toValue: 1,                   duration: 120,     useNativeDriver: true }),
        Animated.timing(translateY, { toValue: screenHeight + 140,  duration,          useNativeDriver: true }),
        Animated.timing(translateX, { toValue: drift,               duration,          useNativeDriver: true }),
        Animated.timing(rotate,     { toValue: 1,                   duration,          useNativeDriver: true }),
      ]),
    ]).start();
  }, []);

  const spin = rotate.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] });

  return (
    <Animated.Text
      style={{
        position: "absolute",
        top: 0,
        left: startX,
        fontSize,
        color,
        opacity,
        transform: [{ translateY }, { translateX }, { rotate: spin }],
      }}
    >
      ★
    </Animated.Text>
  );
}

// ─── One big centred star that zooms in then fades ────────────────────────────
function CentreStarBurst() {
  const scale   = useRef(new Animated.Value(0)).current;
  const opacity = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.sequence([
      Animated.spring(scale,   { toValue: 1, friction: 3, tension: 120, useNativeDriver: true }),
      Animated.delay(600),
      Animated.timing(opacity, { toValue: 0, duration: 400, useNativeDriver: true }),
    ]).start();
  }, []);

  return (
    <Animated.Text
      style={{
        position: "absolute",
        alignSelf: "center",
        top: "35%",
        fontSize: 180,
        color: "#FFD700",
        opacity,
        transform: [{ scale }],
        zIndex: 200,
      }}
    >
      ⭐
    </Animated.Text>
  );
}

// ─── Star rain (80 falling stars) ────────────────────────────────────────────
function StarRain({ screenWidth, screenHeight }) {
  const stars = useRef(
    Array.from({ length: 80 }, (_, i) => ({
      key: i,
      startX: Math.random() * (screenWidth - 140),
      delay:  Math.random() * 600,
    }))
  ).current;

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <CentreStarBurst />
      {stars.map((s) => (
        <StarParticle
          key={s.key}
          startX={s.startX}
          delay={s.delay}
          screenHeight={screenHeight}
        />
      ))}
    </View>
  );
}

// ─── App ──────────────────────────────────────────────────────────────────────
export default function App() {
  const { width, height } = useWindowDimensions();

  // 50% bigger than before: was 0.28/0.22, now 0.42/0.33
  const size = width >= 768 ? width * 0.33 : width * 0.42;

  const [pageIndex,   setPageIndex]   = useState(0);
  const [showWin,     setShowWin]     = useState(false);
  const [connections, setConnections] = useState({});
  const [dragLine,    setDragLine]    = useState(null);

  const animals      = ALL_PAGES[pageIndex];
  const rightAnimals = useMemo(() => shuffle(animals), [pageIndex]);

  // ── Sound ─────────────────────────────────────────────────────────────────
  const sounds = useRef({});
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const correct = new Audio.Sound();
        const wrong   = new Audio.Sound();
        await correct.loadAsync(require("./assets/sounds/correct.mp3"));
        await wrong.loadAsync(require("./assets/sounds/wrong.mp3"));
        if (!mounted) return;
        sounds.current = { correct, wrong };
      } catch (e) { console.log("Sound error:", e); }
    })();
    return () => {
      mounted = false;
      Object.values(sounds.current).forEach((s) => { try { s.unloadAsync(); } catch {} });
    };
  }, []);

  const playSound = (key) => {
    try { sounds.current[key]?.replayAsync(); } catch {}
  };

  // ── Refs that survive renders without causing stale closures ──────────────
  const leftRefs     = useRef({});
  const rightRefs    = useRef({});
  const containerRef = useRef(null);

  // Positions stored as refs — measured eagerly on layout, NOT during drag
  const leftPos         = useRef({});
  const rightPos        = useRef({});
  const containerOffset = useRef({ x: 0, y: 0 });

  // Keep latest state accessible inside pan responder callbacks via refs
  const connectionsRef = useRef({});
  const activeDrag     = useRef(null);    // { id, side }
  const dragLineRef    = useRef(null);

  // Keep setters reachable from pan responders
  const setConnectionsRef = useRef(setConnections);
  const setDragLineRef    = useRef(setDragLine);
  useEffect(() => { setConnectionsRef.current = setConnections; }, []);
  useEffect(() => { setDragLineRef.current    = setDragLine;    }, []);

  // Mirror connections state into ref so pan responders see current value
  useEffect(() => { connectionsRef.current = connections; }, [connections]);

  // Track which animal ids belong to the CURRENT page. leftPos/rightPos
  // accumulate entries across all visited pages (we no longer clear them —
  // see the reset effect below), and since every page shares the same
  // layout, an old page's id can sit at the exact same screen coordinates
  // as a new page's id. Without this filter, the "closest match" search in
  // handleRelease could match against a stale entry from a previous page
  // instead of the current page's correct target.
  const currentIdsRef = useRef(new Set());
  useEffect(() => {
    currentIdsRef.current = new Set(animals.map((a) => a.id));
  }, [animals]);

  // ── Reset on page change ──────────────────────────────────────────────────
  // NOTE: we deliberately do NOT clear leftPos/rightPos/containerOffset here.
  // The new page's boxes remount (key={pageIndex}) and fire onLayout to
  // record their positions, but that can happen before OR after this effect
  // runs. Clearing here would risk wiping out positions that onLayout had
  // already recorded, leaving drag handlers unable to find an origin point.
  // Each page uses unique animal ids, so stale entries from a previous page
  // simply sit unused and cause no conflicts. containerOffset is freshly
  // re-measured at the start of every drag in handleGrant anyway.
  useEffect(() => {
    setConnections({});
    connectionsRef.current = {};
    setDragLine(null);
    dragLineRef.current   = null;
    activeDrag.current    = null;
    // Pan responders are recreated below when animals change
  }, [pageIndex]);

  // ── Win condition ─────────────────────────────────────────────────────────
  // Check that every animal on the CURRENT page is correctly matched, rather
  // than just comparing counts. This avoids a false "win" firing on the very
  // first render of a new page, when `connections` may still briefly hold
  // stale matches from the previous page (same length, different ids).
  useEffect(() => {
    const allMatched =
      animals.length > 0 &&
      animals.every((a) => connections[a.id] === a.id);

    if (allMatched) {
      setShowWin(true);
      const t = setTimeout(() => {
        setShowWin(false);
        setPageIndex((p) => (p < ALL_PAGES.length - 1 ? p + 1 : 0));
      }, 2000);
      return () => clearTimeout(t);
    }
  }, [connections, animals]);

  // ── Measure helpers (called from onLayout — no async nesting) ────────────
  const measureContainer = useCallback(() => {
    containerRef.current?.measureInWindow((x, y) => {
      containerOffset.current = { x, y };
    });
  }, []);

  const measureLeft = useCallback((id) => {
    leftRefs.current[id]?.measureInWindow((x, y, w, h) => {
      leftPos.current[id] = { x: x + w / 2, y: y + h / 2 };
    });
  }, []);

  const measureRight = useCallback((id) => {
    rightRefs.current[id]?.measureInWindow((x, y, w, h) => {
      rightPos.current[id] = { x: x + w / 2, y: y + h / 2 };
    });
  }, []);

  // ── Drag handlers — all use refs, never stale ─────────────────────────────
  const handleGrant = useCallback((id, side, pageX, pageY) => {
    if (connectionsRef.current[id]) return;

    // Re-measure container offset fresh at drag start (one call, no nesting)
    containerRef.current?.measureInWindow((cx, cy) => {
      containerOffset.current = { x: cx, y: cy };
    });

    const posMap = side === "left" ? leftPos : rightPos;
    const origin = posMap.current[id];
    if (!origin) return;

    activeDrag.current = { id, side };
    const line = {
      x1: origin.x - containerOffset.current.x,
      y1: origin.y - containerOffset.current.y,
      x2: pageX    - containerOffset.current.x,
      y2: pageY    - containerOffset.current.y,
    };
    dragLineRef.current = line;
    setDragLineRef.current(line);
  }, []);

  const handleMove = useCallback((pageX, pageY) => {
    if (!activeDrag.current) return;
    const { x: cx, y: cy } = containerOffset.current;
    const next = { ...dragLineRef.current, x2: pageX - cx, y2: pageY - cy };
    dragLineRef.current = next;
    setDragLineRef.current(next);
  }, []);

  const handleRelease = useCallback((pageX, pageY) => {
    const drag = activeDrag.current;
    if (!drag) return;

    const { id: fromId, side } = drag;
    const targetPos = side === "left" ? rightPos : leftPos;

    let closestId = null, closestDist = Infinity;
    Object.keys(targetPos.current).forEach((key) => {
      if (!currentIdsRef.current.has(key)) return; // ignore stale entries from other pages
      const r    = targetPos.current[key];
      const dist = Math.sqrt((pageX - r.x) ** 2 + (pageY - r.y) ** 2);
      if (dist < closestDist) { closestDist = dist; closestId = key; }
    });

    if (closestDist < 140 && closestId === fromId) {
      setConnectionsRef.current((prev) => ({ ...prev, [fromId]: closestId }));
      playSound("correct");
    } else {
      playSound("wrong");
    }

    activeDrag.current  = null;
    dragLineRef.current = null;
    setDragLineRef.current(null);
  }, []);

  // ── Pan responders — created once per animal per page, call stable refs ───
  const leftPanResponders  = useRef({});
  const rightPanResponders = useRef({});

  // Recreate responders whenever the page (and thus animals) changes
  useMemo(() => {
    leftPanResponders.current  = {};
    rightPanResponders.current = {};
    animals.forEach((a) => {
      leftPanResponders.current[a.id] = PanResponder.create({
        onStartShouldSetPanResponder:         () => true,
        onMoveShouldSetPanResponder:          () => true,
        onMoveShouldSetPanResponderCapture:   () => true,
        onPanResponderGrant:   (e) => handleGrant(a.id, "left",  e.nativeEvent.pageX, e.nativeEvent.pageY),
        onPanResponderMove:    (e) => handleMove(e.nativeEvent.pageX, e.nativeEvent.pageY),
        onPanResponderRelease: (e) => handleRelease(e.nativeEvent.pageX, e.nativeEvent.pageY),
        onPanResponderTerminate: ()  => { activeDrag.current = null; setDragLineRef.current(null); },
      });
      rightPanResponders.current[a.id] = PanResponder.create({
        onStartShouldSetPanResponder:         () => true,
        onMoveShouldSetPanResponder:          () => true,
        onMoveShouldSetPanResponderCapture:   () => true,
        onPanResponderGrant:   (e) => handleGrant(a.id, "right", e.nativeEvent.pageX, e.nativeEvent.pageY),
        onPanResponderMove:    (e) => handleMove(e.nativeEvent.pageX, e.nativeEvent.pageY),
        onPanResponderRelease: (e) => handleRelease(e.nativeEvent.pageX, e.nativeEvent.pageY),
        onPanResponderTerminate: ()  => { activeDrag.current = null; setDragLineRef.current(null); },
      });
    });
  }, [pageIndex]);

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <SafeAreaView style={styles.container}>

      {/* Progress dots */}
      <View style={styles.progress}>
        {ALL_PAGES.map((_, i) => (
          <View
            key={i}
            style={[
              styles.dot,
              i === pageIndex && styles.dotActive,
              i < pageIndex  && styles.dotDone,
            ]}
          />
        ))}
      </View>

      {/* Board — key forces remount on page change */}
      <View
        key={pageIndex}
        ref={containerRef}
        style={styles.board}
        onLayout={measureContainer}
      >
        <Svg style={StyleSheet.absoluteFill} pointerEvents="none">
          {dragLine && (
            <Line
              x1={dragLine.x1} y1={dragLine.y1}
              x2={dragLine.x2} y2={dragLine.y2}
              stroke="#FF9EC8" strokeWidth={10} strokeLinecap="round"
            />
          )}
          {Object.entries(connections).map(([fromId, toId], i) => {
            const a  = leftPos.current[fromId];
            const b  = rightPos.current[toId];
            if (!a || !b) return null;
            const cx = containerOffset.current.x;
            const cy = containerOffset.current.y;
            return (
              <Line
                key={i}
                x1={a.x - cx} y1={a.y - cy}
                x2={b.x - cx} y2={b.y - cy}
                stroke="#FF9EC8" strokeWidth={10} strokeLinecap="round"
              />
            );
          })}
        </Svg>

        {/* Left column */}
        <View style={styles.col}>
          {animals.map((a) => (
            <View
              key={a.id}
              ref={(node) => { if (node) leftRefs.current[a.id] = node; }}
              {...leftPanResponders.current[a.id].panHandlers}
              onLayout={() => measureLeft(a.id)}
              style={[styles.box, { width: size, height: size }, connections[a.id] && styles.matched]}
            >
              <Image source={a.image} style={styles.img} />
              {connections[a.id] && (
                <View style={styles.checkBadge}>
                  <Text style={styles.checkText}>✓</Text>
                </View>
              )}
            </View>
          ))}
        </View>

        {/* Right column */}
        <View style={styles.colRight}>
          {rightAnimals.map((a) => (
            <View
              key={a.id}
              ref={(node) => { if (node) rightRefs.current[a.id] = node; }}
              {...rightPanResponders.current[a.id].panHandlers}
              onLayout={() => measureRight(a.id)}
              style={[styles.box, { width: size, height: size }, connections[a.id] && styles.matched]}
            >
              <Image source={a.image} style={styles.img} />
              {connections[a.id] && (
                <View style={styles.checkBadge}>
                  <Text style={styles.checkText}>✓</Text>
                </View>
              )}
            </View>
          ))}
        </View>
      </View>

      {/* Star rain — only shown on win, not on page load */}
      {showWin && <StarRain screenWidth={width} screenHeight={height} />}

    </SafeAreaView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#FFF9F0" },
  progress:  {
    flexDirection: "row", justifyContent: "center",
    alignItems: "center", paddingTop: 14, gap: 10,
  },
  dot:       { width: 13, height: 13, borderRadius: 7, backgroundColor: "#E0D0C0" },
  dotActive: { backgroundColor: "#FF9EC8", transform: [{ scale: 1.4 }] },
  dotDone:   { backgroundColor: "#A8E6CF" },
  board: {
    flex: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 12,
  },
  col: {
    flex: 1,
    justifyContent: "space-evenly",
    alignItems: "flex-start",
    paddingVertical: 20,
  },
  colRight: {
    flex: 1,
    justifyContent: "space-evenly",
    alignItems: "flex-end",
    paddingVertical: 20,
  },
  box:        { justifyContent: "center", alignItems: "center" },
  img:        { width: "100%", height: "100%", resizeMode: "contain" },
  matched:    { opacity: 0.55 },
  checkBadge: {
    position: "absolute", bottom: 2, right: 2,
    width: 28, height: 28, borderRadius: 14,
    backgroundColor: "#A8E6CF",
    justifyContent: "center", alignItems: "center",
  },
  checkText: { fontSize: 16, color: "#fff", fontWeight: "bold" },
});