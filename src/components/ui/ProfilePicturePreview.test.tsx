import { act, create } from 'react-test-renderer';
import { Modal, StyleSheet } from 'react-native';
import { ProfilePicturePreview } from './ProfilePicturePreview';

describe('ProfilePicturePreview', () => {
  const touchEvent = (points: Array<[number, number]>) => ({
    nativeEvent: {
      touches: points.map(([pageX, pageY]) => ({ pageX, pageY })),
    },
  });

  it('opens a large circular preview and closes when the backdrop is pressed', () => {
    let tree: ReturnType<typeof create> | undefined;
    act(() => {
      tree = create(
        <ProfilePicturePreview
          avatarUrl="https://example.test/avatar.jpg"
          name="Alex Morgan"
          size={44}
        />
      );
    });

    const avatar = tree!.root.findByProps({ accessibilityLabel: "View Alex Morgan's profile picture" });
    act(() => avatar.props.onPress());

    const modal = tree!.root.findByType(Modal);
    expect(modal.props.visible).toBe(true);
    const preview = tree!.root.findByProps({ testID: 'profile-picture-preview' });
    const previewStyle = StyleSheet.flatten(preview.props.style);
    expect(previewStyle.aspectRatio).toBe(1);
    expect(previewStyle.borderRadius).toBe(previewStyle.width / 2);

    act(() => tree!.root.findByProps({ testID: 'profile-picture-preview-backdrop' }).props.onPress());
    expect(tree!.root.findAllByType(Modal)).toHaveLength(0);
    act(() => tree!.unmount());
  });

  it('pinches to zoom in and out, clamps zoom, and resets when closed', () => {
    let tree: ReturnType<typeof create> | undefined;
    act(() => {
      tree = create(
        <ProfilePicturePreview
          avatarUrl="https://example.test/avatar.jpg"
          name="Alex Morgan"
          size={44}
        />
      );
    });

    act(() => tree!.root.findByProps({ accessibilityLabel: "View Alex Morgan's profile picture" }).props.onPress());
    const preview = tree!.root.findByProps({ testID: 'profile-picture-preview' });
    const enlargedPhoto = () => tree!.root.findByProps({
      accessibilityLabel: "Alex Morgan's enlarged profile photo",
    });

    act(() => {
      preview.props.onTouchStart(touchEvent([[-50, 0], [50, 0]]));
      preview.props.onTouchMove(touchEvent([[-100, 0], [100, 0]]));
    });
    expect(StyleSheet.flatten(enlargedPhoto().props.style).transform).toEqual([
      { scale: 2 },
      { translateX: 0 },
      { translateY: 0 },
    ]);

    act(() => {
      preview.props.onTouchEnd(touchEvent([[0, 0]]));
      preview.props.onTouchStart(touchEvent([[-100, 0], [100, 0]]));
      preview.props.onTouchMove(touchEvent([[-25, 0], [25, 0]]));
    });
    expect(StyleSheet.flatten(enlargedPhoto().props.style).transform).toEqual([
      { scale: 1 },
      { translateX: 0 },
      { translateY: 0 },
    ]);

    act(() => {
      preview.props.onTouchEnd(touchEvent([]));
      preview.props.onTouchStart(touchEvent([[-50, 0], [50, 0]]));
      preview.props.onTouchMove(touchEvent([[-250, 0], [250, 0]]));
    });
    expect(StyleSheet.flatten(enlargedPhoto().props.style).transform).toEqual([
      { scale: 3 },
      { translateX: 0 },
      { translateY: 0 },
    ]);
    expect(tree!.root.findAllByProps({ testID: 'profile-picture-zoom-in' })).toHaveLength(0);

    act(() => tree!.root.findByProps({ testID: 'profile-picture-preview-backdrop' }).props.onPress());
    act(() => tree!.root.findByProps({ accessibilityLabel: "View Alex Morgan's profile picture" }).props.onPress());
    expect(StyleSheet.flatten(enlargedPhoto().props.style).transform).toEqual([
      { scale: 1 },
      { translateX: 0 },
      { translateY: 0 },
    ]);
    act(() => tree!.unmount());
  });

  it('pans with one or two fingers at reduced speed and clamps movement to the circular crop', () => {
    let tree: ReturnType<typeof create> | undefined;
    act(() => {
      tree = create(
        <ProfilePicturePreview
          avatarUrl="https://example.test/avatar.jpg"
          name="Alex Morgan"
          size={44}
        />
      );
    });

    act(() => tree!.root.findByProps({ accessibilityLabel: "View Alex Morgan's profile picture" }).props.onPress());
    const preview = tree!.root.findByProps({ testID: 'profile-picture-preview' });
    const enlargedPhoto = () => tree!.root.findByProps({
      accessibilityLabel: "Alex Morgan's enlarged profile photo",
    });
    const previewSize = StyleSheet.flatten(preview.props.style).width;

    act(() => {
      preview.props.onTouchStart(touchEvent([[-50, 0], [50, 0]]));
      preview.props.onTouchMove(touchEvent([[-100, 0], [100, 0]]));
      preview.props.onTouchEnd(touchEvent([[100, 100]]));
      preview.props.onTouchStart(touchEvent([[0, 0]]));
      preview.props.onTouchMove(touchEvent([[100, 100]]));
    });
    expect(StyleSheet.flatten(enlargedPhoto().props.style).transform).toEqual([
      { scale: 2 },
      { translateX: 40 },
      { translateY: 40 },
    ]);

    act(() => {
      preview.props.onTouchEnd(touchEvent([]));
      preview.props.onTouchStart(touchEvent([[0, 0], [100, 0]]));
      preview.props.onTouchMove(touchEvent([[100, -50], [200, -50]]));
    });
    expect(StyleSheet.flatten(enlargedPhoto().props.style).transform).toEqual([
      { scale: 2 },
      { translateX: 80 },
      { translateY: 20 },
    ]);

    act(() => {
      preview.props.onTouchEnd(touchEvent([]));
      preview.props.onTouchStart(touchEvent([[-50, 0], [50, 0]]));
      preview.props.onTouchMove(touchEvent([[-150, 0], [150, 0]]));
      preview.props.onTouchEnd(touchEvent([]));
      preview.props.onTouchStart(touchEvent([[0, 0], [100, 0]]));
      preview.props.onTouchMove(touchEvent([[10000, 10000], [10100, 10000]]));
    });
    const maxOffset = previewSize;
    expect(StyleSheet.flatten(enlargedPhoto().props.style).transform).toEqual([
      { scale: 3 },
      { translateX: maxOffset },
      { translateY: maxOffset },
    ]);

    act(() => tree!.root.findByProps({ testID: 'profile-picture-preview-backdrop' }).props.onPress());
    act(() => tree!.root.findByProps({ accessibilityLabel: "View Alex Morgan's profile picture" }).props.onPress());
    expect(StyleSheet.flatten(enlargedPhoto().props.style).transform).toEqual([
      { scale: 1 },
      { translateX: 0 },
      { translateY: 0 },
    ]);
    act(() => tree!.unmount());
  });

  it('uses the empty-avatar action when the user has not added a photo', () => {
    const onPressWithoutImage = jest.fn();
    let tree: ReturnType<typeof create> | undefined;
    act(() => {
      tree = create(
        <ProfilePicturePreview name="Alex Morgan" size={44} onPressWithoutImage={onPressWithoutImage} />
      );
    });

    act(() => tree!.root.findByProps({ accessibilityLabel: 'Profile picture for Alex Morgan' }).props.onPress());
    expect(onPressWithoutImage).toHaveBeenCalledTimes(1);
    expect(tree!.root.findAllByType(Modal)).toHaveLength(0);
    act(() => tree!.unmount());
  });
});
