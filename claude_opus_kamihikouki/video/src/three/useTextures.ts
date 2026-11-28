import { useEffect, useState } from "react";
import * as THREE from "three";
import { cancelRender, continueRender, delayRender, staticFile } from "remotion";

// 画像を three.js のテクスチャとして読み込む。読み込みが終わるまで書き出しを待たせる。
// 失敗したらファイル名つきで書き出しを止める。
export function useTextures(names: string[]): Record<string, THREE.Texture> | null {
  const [handle] = useState(() => delayRender(`textures: ${names.join(",")}`));
  const [tex, setTex] = useState<Record<string, THREE.Texture> | null>(null);
  useEffect(() => {
    const loader = new THREE.TextureLoader();
    let alive = true;
    Promise.all(
      names.map(
        (n) =>
          new Promise<[string, THREE.Texture]>((resolve, reject) => {
            loader.load(
              staticFile(`img/${n}`),
              (t) => {
                t.colorSpace = THREE.SRGBColorSpace;
                t.anisotropy = 8;
                resolve([n, t]);
              },
              undefined,
              () => reject(new Error(`画像を読み込めません: public/img/${n}`)),
            );
          }),
      ),
    )
      .then((pairs) => {
        if (!alive) return;
        setTex(Object.fromEntries(pairs));
        continueRender(handle);
      })
      .catch((e) => cancelRender(e));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return tex;
}
