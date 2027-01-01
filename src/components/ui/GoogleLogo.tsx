import Svg, { Path } from 'react-native-svg';

interface GoogleLogoProps {
  size?: number;
}

export function GoogleLogo({ size = 20 }: GoogleLogoProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48" accessibilityLabel="Google">
      <Path
        fill="#4285F4"
        d="M43.6 24.5c0-1.6-.1-3.1-.4-4.5H24v8.5h11c-.5 2.7-2 5-4.3 6.5l7 5.4c4.1-3.8 6.4-9.4 6.4-15.9z"
      />
      <Path
        fill="#34A853"
        d="M24 44c5.8 0 10.7-1.9 14.3-5.1l-7-5.4c-1.9 1.3-4.4 2.1-7.3 2.1-5.6 0-10.3-3.8-12-8.9l-7.2 5.6C8.6 39.1 15.7 44 24 44z"
      />
      <Path
        fill="#FBBC05"
        d="M12 26.7a12.4 12.4 0 0 1 0-5.4l-7.2-5.6a21.7 21.7 0 0 0 0 16.6l7.2-5.6z"
      />
      <Path
        fill="#EA4335"
        d="M24 9.5c3.2 0 6 .9 8.2 3.1l6.2-6.2C34.7 2.7 29.8 0 24 0 15.7 0 8.6 4.9 4.8 12.1l7.2 5.6c1.7-5.1 6.4-8.2 12-8.2z"
      />
    </Svg>
  );
}
