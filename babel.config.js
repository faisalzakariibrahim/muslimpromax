module.exports = function (api) {
  api.cache(true);
  // babel-preset-expo adds the react-native-worklets plugin (Reanimated 4)
  // automatically, so no plugin entry is needed here.
  return { presets: ["babel-preset-expo"] };
};
