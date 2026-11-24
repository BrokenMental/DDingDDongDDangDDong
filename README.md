# DDiiiNGDDoooNG

키보드와 마우스로 음을 연주하는 브라우저 음악 앱입니다.

## 로컬 실행

[Vite](https://vite.dev/guide/)를 사용합니다. Node.js 20.19 이상인 20.x 버전 또는 Node.js 22.12 이상과 npm이 필요합니다.

저장소 루트에서 다음 명령을 실행합니다.

```powershell
npm ci
npm run dev
```

브라우저에서 `http://127.0.0.1:5173/`을 엽니다. 포트가 이미 사용 중이면 터미널에 표시된 주소로 접속합니다.

## 연주

상단에서 피아노, 신스, 타악기 중 하나를 선택합니다. 화면에서 누르거나 표시된 컴퓨터 키로 연주합니다. 첫 연주 입력에서 오디오가 활성화됩니다.

- 피아노와 신스의 흰 건반 `A S D F G H J K`는 `C4`부터 `C5`까지, 검은 건반 `W E T Y U`는 `C♯4 D♯4 F♯4 G♯4 A♯4`를 연주합니다. 여러 건반을 동시에 눌러 화음을 연주할 수 있습니다.
- 타악기의 `A`는 킥, `S`는 스네어, `D`는 닫힌 하이햇, `F`는 열린 하이햇입니다. 각 타격은 짧게 감쇠하며 여러 패드를 함께 연주할 수 있습니다.
- 모든 음색은 Tone.js로 합성합니다. 외부 오디오 샘플은 사용하지 않습니다.

## 빌드

```powershell
npm run build
```

빌드 결과는 `dist/`에 생성됩니다. 다음 구현 작업은 [TODO.md](TODO.md)에서 확인할 수 있습니다.

## 의존성과 라이선스

- 앱은 Tone.js 15.1.22를 사용하고, 개발 서버 및 빌드에는 Vite 8.3.8을 사용합니다. 둘 다 MIT 라이선스로 상업적 사용이 가능하며, 사본을 재배포할 때 저작권과 라이선스 고지를 포함해야 합니다. [Tone.js 라이선스](https://github.com/Tonejs/Tone.js/blob/15.1.22/LICENSE.md) · [Vite 라이선스](https://github.com/vitejs/vite/blob/v8.3.8/LICENSE)
- 브라우저 번들에 포함된 패키지의 라이선스는 MIT와 0BSD입니다. `npm run build`가 `dist/third-party-licenses.md`를 생성합니다. 배포할 때 이 파일을 `dist/`에 함께 포함합니다. [Vite 라이선스 출력 옵션](https://vite.dev/config/build-options.html#build-license)
- 잠금 파일에 기록된 개발 도구의 간접 의존성에도 상업적 사용이 허용됩니다. 개발 도구 자체를 재배포할 때는 MPL-2.0의 해당 소스 제공 조건 등 각 패키지의 라이선스 조건을 따릅니다. [Mozilla MPL FAQ](https://www.mozilla.org/en-US/MPL/2.0/FAQ/)
