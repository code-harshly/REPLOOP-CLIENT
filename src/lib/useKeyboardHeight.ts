import { useEffect, useState } from 'react';
import { Keyboard, Platform } from 'react-native';

/**
 * Live keyboard height (0 when hidden). KeyboardAvoidingView under-shifts
 * inside this app's absolute-fill overlays — about half the composer stayed
 * behind the keyboard — so chats pad themselves by the measured height
 * instead (same mechanism BottomSheet already uses successfully).
 *
 * Tracks *change-frame* events as well as show/hide: both iOS (predictive
 * bar) and Gboard (suggestion strip) grow the keyboard shortly after the
 * initial show event, and a single-shot measurement leaves the composer
 * ~20% buried. Continuous tracking follows every resize.
 */
export function useKeyboardHeight(): number {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const changeEvent =
      Platform.OS === 'ios' ? 'keyboardWillChangeFrame' : 'keyboardDidChangeFrame';
    const applyHeight = (e: any) => {
      const next = e?.endCoordinates?.height ?? 0;
      setHeight((prev) => (prev === next ? prev : next));
    };
    const showSub = Keyboard.addListener(showEvent, applyHeight);
    const changeSub = Keyboard.addListener(changeEvent, applyHeight);
    const hideSub = Keyboard.addListener(hideEvent, () => setHeight(0));
    return () => {
      showSub.remove();
      changeSub.remove();
      hideSub.remove();
    };
  }, []);
  return height;
}
