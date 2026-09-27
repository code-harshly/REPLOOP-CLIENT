/**
 * Tailwind config — REQUIRED for NativeWind.
 *
 * `nativewind/babel` resolves this file at build time via Tailwind's
 * `resolveConfigPath`. If it is missing, the plugin does not throw — it
 * silently emits plain JSX, so every `className` in the app becomes a no-op
 * string and layouts collapse to unstyled block flow with no build error and
 * no runtime warning. Do not delete this file.
 *
 * The native style mappings are injected by the babel plugin itself, so no
 * `presets` entry is needed here. There is also no global stylesheet: NativeWind
 * resolves classes into style objects at build time, so the Tailwind CSS
 * pipeline is not in play.
 */
module.exports = {
  content: ['./app/**/*.{js,jsx,ts,tsx}', './src/**/*.{js,jsx,ts,tsx}'],
  theme: { extend: {} },
  plugins: [],
};
