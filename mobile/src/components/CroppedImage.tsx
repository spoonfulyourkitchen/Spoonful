import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Image, LayoutChangeEvent, Platform, StyleProp, View, ViewStyle } from 'react-native';

import { IMAGE_HEADERS, imageSource, isThumbUrl, tinyUrl } from '../lib/image-url';
import { clampCrop, getCrop, isCropDefault, type PhotoCrop } from '../lib/photo-crop';

/**
 * Photo with an instant blurred preview: a tiny copy (a few kB) paints right
 * away, the real thumbnail fades in on top once it is decoded. No skeleton, no
 * empty card while the network works.
 */
export function CroppedImage({
  uri,
  source,
  style,
  imageStyle,
  resizeMode = 'cover',
  onError,
  onLoad,
  thumbWidth,
  cropVersion = 0,
}: {
  uri?: string | null;
  source?: any;
  style?: StyleProp<ViewStyle>;
  imageStyle?: object;
  resizeMode?: 'cover' | 'contain' | 'stretch' | 'center';
  onError?: () => void;
  onLoad?: () => void;
  thumbWidth?: number;
  cropVersion?: number;
}) {
  const [crop, setCropState] = useState<PhotoCrop | null>(null);
  const [size, setSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [tryOriginal, setTryOriginal] = useState(false);
  const [imgSize, setImgSize] = useState<{ w: number; h: number } | null>(null);
  // The tiny preview stays under the real photo until its fade-in has
  // finished; unmounting it at onLoad would flash the empty card background
  // for the length of the fade.
  const [fadeDone, setFadeDone] = useState(false);
  const fade = useRef(new Animated.Value(0)).current;
  const loadedRef = useRef(false);

  useEffect(() => {
    let alive = true;
    if (!uri) {
      setCropState(null);
      setImgSize(null);
      return () => {
        alive = false;
      };
    }
    getCrop(uri).then((c) => {
      if (!alive) return;
      setCropState(c);
      // The image size is only needed for a custom crop. Loading it for every
      // image would download each picture twice.
      if (!c || isCropDefault(c)) return;
      try {
        Image.getSize(
          uri,
          (w, h) => {
            if (alive && w > 0 && h > 0) setImgSize({ w, h });
          },
          () => undefined,
        );
      } catch {}
    });
    return () => {
      alive = false;
    };
  }, [uri, cropVersion]);

  const onImageLoad = (event: any) => {
    const src = event?.nativeEvent?.source;
    if (src?.width > 0 && src?.height > 0) {
      setImgSize((prev) => (prev && prev.w === src.width && prev.h === src.height ? prev : { w: src.width, h: src.height }));
    }
    if (!loadedRef.current) {
      loadedRef.current = true;
      fade.setValue(0);
      Animated.timing(fade, {
        toValue: 1,
        duration: 170,
        useNativeDriver: Platform.OS !== 'web',
      }).start(({ finished }) => {
        if (finished) setFadeDone(true);
      });
      onLoad?.();
    }
  };

  useEffect(() => {
    loadedRef.current = false;
    setFadeDone(false);
    setTryOriginal(false);
    fade.setValue(0);
  }, [uri, thumbWidth, fade]);

  const pictureSource = useMemo(
    () => source ?? imageSource(uri, thumbWidth, tryOriginal),
    [source, uri, thumbWidth, tryOriginal],
  );
  const tiny = useMemo(() => (!source && thumbWidth ? tinyUrl(uri) : undefined), [source, thumbWidth, uri]);
  const tinyShown = !!tiny && !fadeDone;

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (width !== size.w || height !== size.h) setSize({ w: width, h: height });
  };

  const handleError = () => {
    if (thumbWidth && !tryOriginal && !source) {
      setTryOriginal(true);
      return;
    }
    onError?.();
  };

  const active = crop && !isCropDefault(crop) && size.w > 0 && size.h > 0;
  const c = active ? clampCrop(crop as PhotoCrop) : null;

  const known = crop && crop.iw && crop.ih && crop.iw > 0 && crop.ih > 0
    ? { w: crop.iw, h: crop.ih }
    : imgSize;
  const view = (() => {
    if (!c || !known || size.w <= 0 || size.h <= 0) return null;
    const base = Math.max(size.w / known.w, size.h / known.h);
    const scale = base * c.zoom;
    const drawW = known.w * scale;
    const drawH = known.h * scale;
    const left = Math.min(0, Math.max(size.w - drawW, size.w / 2 - c.fx * drawW));
    const top = Math.min(0, Math.max(size.h - drawH, size.h / 2 - c.fy * drawH));
    return { width: drawW, height: drawH, left, top };
  })();

  return (
    <View style={[{ overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }, style]} onLayout={onLayout}>
      {uri ? (
        c?.whole ? (
          <Image
            source={pictureSource}
            resizeMode="contain"
            onError={handleError}
            onLoad={onImageLoad}
            style={[{ width: '100%', height: '100%' }, imageStyle]}
          />
        ) : view ? (
          <Image
            source={pictureSource}
            resizeMode="stretch"
            onError={handleError}
            onLoad={onImageLoad}
            style={{ position: 'absolute', left: view.left, top: view.top, width: view.width, height: view.height }}
          />
        ) : (
          <>
            {tinyShown ? (
              <Image
                source={{ uri: tiny as string, headers: IMAGE_HEADERS }}
                resizeMode="cover"
                blurRadius={16}
                style={{ position: 'absolute', left: 0, top: 0, width: '100%', height: '100%', transform: [{ scale: 1.18 }] }}
              />
            ) : null}
            <Animated.Image
              source={pictureSource}
              resizeMode={resizeMode}
              onError={handleError}
              onLoad={onImageLoad}
              style={[{ width: '100%', height: '100%', opacity: fade }, imageStyle]}
            />
          </>
        )
      ) : null}
    </View>
  );
}

export const croppedImageUsesThumb = (uri?: string | null, thumbWidth?: number) =>
  !!thumbWidth && isThumbUrl(imageSource(uri, thumbWidth)?.uri);

export default CroppedImage;
