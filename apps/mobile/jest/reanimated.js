// A small stand-in for react-native-reanimated under Jest: the shipped mock needs a native
// runtime this setup does not have. Animated components are plain ones, shared values are
// plain objects, and animations jump straight to their end value.
const React = require('react');
const { View, Text, ScrollView, Image } = require('react-native');

const identity = (value) => value;
// Layout animation builders chain (FadeIn.duration(200).springify()...); every call returns
// the same plain object. A Proxy would also answer `then` and Symbol.iterator, which hangs React.
const builderMethods = [
  'duration', 'delay', 'springify', 'damping', 'stiffness', 'mass', 'easing', 'withCallback',
  'withInitialValues', 'randomDelay', 'reduceMotion', 'overshootClamping', 'dampingRatio',
];
const builder = () => {
  const chain = {};
  for (const method of builderMethods) chain[method] = () => chain;
  chain.build = () => () => ({});
  return chain;
};
const layoutNames = [
  'FadeIn', 'FadeOut', 'FadeInDown', 'FadeInUp', 'FadeOutUp', 'FadeOutDown', 'FadeInLeft',
  'FadeInRight', 'FadeOutLeft', 'FadeOutRight', 'SlideInDown', 'SlideOutDown', 'SlideInRight',
  'SlideOutLeft', 'ZoomIn', 'ZoomOut', 'LinearTransition', 'Layout', 'CurvedTransition',
];
const layouts = Object.fromEntries(layoutNames.map((name) => [name, builder()]));

const createAnimatedComponent = (Component) => {
  const AnimatedComponent = React.forwardRef((props, ref) =>
    React.createElement(Component, { ...props, ref }),
  );
  AnimatedComponent.displayName = 'AnimatedComponent';
  return AnimatedComponent;
};

const Animated = {
  View,
  Text,
  ScrollView,
  Image,
  createAnimatedComponent,
};

const easingFn = () => identity;
module.exports = {
  __esModule: true,
  default: Animated,
  ...Animated,
  ...layouts,
  useSharedValue: (initial) => {
    const ref = React.useRef(null);
    if (ref.current === null) {
      const shared = { value: initial };
      shared.get = () => shared.value;
      shared.set = (next) => {
        shared.value = typeof next === 'function' ? next(shared.value) : next;
      };
      ref.current = shared;
    }
    return ref.current;
  },
  useAnimatedStyle: (fn) => fn(),
  useDerivedValue: (fn) => ({ value: fn() }),
  useAnimatedReaction: () => undefined,
  useAnimatedScrollHandler: () => () => undefined,
  // animations finish at once in tests, so completion callbacks run straight away
  withTiming: (value, _config, callback) => {
    if (callback) callback(true);
    return value;
  },
  withSpring: (value, _config, callback) => {
    if (callback) callback(true);
    return value;
  },
  withDelay: (_delay, value) => value,
  withSequence: (...values) => values[values.length - 1],
  withRepeat: identity,
  cancelAnimation: () => undefined,
  interpolate: (value, input, output) => {
    if (value <= input[0]) return output[0];
    if (value >= input[input.length - 1]) return output[output.length - 1];
    return output[0] + ((value - input[0]) / (input[1] - input[0])) * (output[1] - output[0]);
  },
  Extrapolation: { CLAMP: 'clamp', EXTEND: 'extend', IDENTITY: 'identity' },
  runOnJS: (fn) => fn,
  Easing: {
    linear: identity,
    ease: identity,
    quad: identity,
    cubic: identity,
    bezier: easingFn,
    in: easingFn,
    out: easingFn,
    inOut: easingFn,
  },
  ReduceMotion: { System: 'system', Always: 'always', Never: 'never' },
};
