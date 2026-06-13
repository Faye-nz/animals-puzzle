import React, { useMemo, useRef, useState } from "react";
import {
  SafeAreaView,
  View,
  Image,
  StyleSheet,
  useWindowDimensions,
  PanResponder,
} from "react-native";
import Svg, { Line } from "react-native-svg";
import { Audio } from "expo-av";

const ANIMALS = [
  { id: "dog", image: require("./assets/animals/dog.png") },
  { id: "cat", image: require("./assets/animals/cat.png") },
  { id: "rabbit", image: require("./assets/animals/rabbit.png") },
  { id: "frog", image: require("./assets/animals/frog.png") },
  { id: "lion", image: require("./assets/animals/lion.png") },
];

function shuffle(arr) {
  return [...arr].sort(() => Math.random() - 0.5);
}

export default function App() {
  const { width } = useWindowDimensions();
  const size = width >= 768 ? width * 0.25 : width * 0.28;

  const rightAnimals = useMemo(() => shuffle(ANIMALS), []);

  const leftRefs = useRef({});
  const rightRefs = useRef({});
  const containerRef = useRef(null);

  const leftPos = useRef({});
  const rightPos = useRef({});
  const containerOffset = useRef({ x: 0, y: 0 });

  const activeId = useRef(null);

  const [dragLine, setDragLine] = useState(null);
  const [connections, setConnections] = useState({});

  // ───────────────── SOUND SYSTEM (ADDED ONLY) ─────────────────
  const sounds = useRef({});

  React.useEffect(() => {
    let mounted = true;

    const loadSounds = async () => {
      try {
        const correct = new Audio.Sound();
        const wrong = new Audio.Sound();

        await correct.loadAsync(require("./assets/sounds/correct.mp3"));
        await wrong.loadAsync(require("./assets/sounds/wrong.mp3"));

        if (!mounted) return;

        sounds.current.correct = correct;
        sounds.current.wrong = wrong;
      } catch (e) {
        console.log("Sound error:", e);
      }
    };

    loadSounds();

    return () => {
      mounted = false;
      Object.values(sounds.current).forEach((s) => {
        try {
          s.unloadAsync();
        } catch {}
      });
    };
  }, []);

  const playSound = async (key) => {
    try {
      const sound = sounds.current[key];
      if (!sound) return;
      await sound.replayAsync();
    } catch (e) {}
  };

  // ───────────────── measure helpers ─────────────────

  const measureContainer = () => {
    containerRef.current?.measureInWindow((x, y) => {
      containerOffset.current = { x, y };
    });
  };

  const measureBox = (refMap, posMap, id) => {
    const node = refMap.current[id];
    if (!node) return;
    node.measureInWindow((x, y, w, h) => {
      posMap.current[id] = { x: x + w / 2, y: y + h / 2 };
    });
  };

  const withFreshContainer = (callback) => {
    containerRef.current?.measureInWindow((cx, cy) => {
      containerOffset.current = { x: cx, y: cy };
      callback(cx, cy);
    });
  };

  const withFreshLeftPos = (id, callback) => {
    const node = leftRefs.current[id];
    if (!node) return;
    node.measureInWindow((x, y, w, h) => {
      const center = { x: x + w / 2, y: y + h / 2 };
      leftPos.current[id] = center;
      callback(center);
    });
  };

  // ───────────────── DRAG LOGIC (UNCHANGED) ─────────────────

  const startDrag = (id, pageX, pageY) => {
    if (connections[id]) return;

    activeId.current = id;

    withFreshContainer((cx, cy) => {
      withFreshLeftPos(id, (center) => {
        setDragLine({
          from: id,
          x1: center.x - cx,
          y1: center.y - cy,
          x2: pageX - cx,
          y2: pageY - cy,
        });
      });
    });
  };

  const moveDrag = (pageX, pageY) => {
    const { x: cx, y: cy } = containerOffset.current;
    setDragLine((prev) => {
      if (!prev) return null;
      return { ...prev, x2: pageX - cx, y2: pageY - cy };
    });
  };

  const endDrag = (pageX, pageY) => {
    const fromId = activeId.current;
    if (!fromId) return;

    let closestId = null;
    let closestDist = Infinity;

    Object.keys(rightPos.current).forEach((key) => {
      const r = rightPos.current[key];
      const dx = pageX - r.x;
      const dy = pageY - r.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < closestDist) {
        closestDist = dist;
        closestId = key;
      }
    });

    const THRESHOLD = 120;

    if (closestDist < THRESHOLD && closestId === fromId) {
      setConnections((prev) => ({ ...prev, [fromId]: closestId }));
      playSound("correct");   // 🔊 added
    } else {
      playSound("wrong");     // 🔊 added
    }

    activeId.current = null;
    setDragLine(null);
  };

  // ───────────────── pan responders ─────────────────

  const panResponders = useRef({});
  ANIMALS.forEach((a) => {
    if (!panResponders.current[a.id]) {
      panResponders.current[a.id] = PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onPanResponderGrant: (evt) => {
          const { pageX, pageY } = evt.nativeEvent;
          startDrag(a.id, pageX, pageY);
        },
        onPanResponderMove: (evt) => {
          const { pageX, pageY } = evt.nativeEvent;
          moveDrag(pageX, pageY);
        },
        onPanResponderRelease: (evt) => {
          const { pageX, pageY } = evt.nativeEvent;
          endDrag(pageX, pageY);
        },
      });
    }
  });

  // ───────────────── render ─────────────────

  return (
    <SafeAreaView style={styles.container}>
      <View ref={containerRef} style={styles.board} onLayout={measureContainer}>
        <Svg style={StyleSheet.absoluteFill}>
          {dragLine && (
            <Line
              x1={dragLine.x1}
              y1={dragLine.y1}
              x2={dragLine.x2}
              y2={dragLine.y2}
              stroke="pink"
              strokeWidth={8}
              strokeLinecap="round"
            />
          )}

          {Object.entries(connections).map(([fromId, toId], i) => {
            const a = leftPos.current[fromId];
            const b = rightPos.current[toId];
            if (!a || !b) return null;
            const { x: cx, y: cy } = containerOffset.current;

            return (
              <Line
                key={i}
                x1={a.x - cx}
                y1={a.y - cy}
                x2={b.x - cx}
                y2={b.y - cy}
                stroke="pink"
                strokeWidth={8}
                strokeLinecap="round"
              />
            );
          })}
        </Svg>

        <View style={styles.col}>
          {ANIMALS.map((a) => (
            <View
              key={a.id}
              ref={(node) => {
                if (node) leftRefs.current[a.id] = node;
              }}
              {...panResponders.current[a.id].panHandlers}
              onLayout={() => measureBox(leftRefs, leftPos, a.id)}
              style={[
                styles.box,
                { width: size, height: size },
                connections[a.id] && styles.matched,
              ]}
            >
              <Image source={a.image} style={styles.img} />
            </View>
          ))}
        </View>

        <View style={styles.colRight}>
          {rightAnimals.map((a) => (
            <View
              key={a.id}
              ref={(node) => {
                if (node) rightRefs.current[a.id] = node;
              }}
              onLayout={() => measureBox(rightRefs, rightPos, a.id)}
              style={[
                styles.box,
                { width: size, height: size },
                connections[a.id] && styles.matched,
              ]}
            >
              <Image source={a.image} style={styles.img} />
            </View>
          ))}
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "white" },
  board: {
    flex: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 20,
  },
  col: {
    flex: 1,
    justifyContent: "space-evenly",
    alignItems: "flex-start",
    paddingVertical: 70,
  },
  colRight: {
    flex: 1,
    justifyContent: "space-evenly",
    alignItems: "flex-end",
    paddingVertical: 70,
  },
  box: { justifyContent: "center", alignItems: "center" },
  img: { width: "100%", height: "100%", resizeMode: "contain" },
  matched: { opacity: 1 },
});