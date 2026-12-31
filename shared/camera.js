// Camera + face finding shared by sample A and sample B.
// Everything here runs inside the phone's browser. No camera frame is uploaded anywhere:
// the two addresses below are only DOWNLOADS of the face-finding program and its model.

// Same versions and settings that were already proven on a Samsung phone and an iPhone.
import { FaceLandmarker, FilesetResolver }
  from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs";

const WASM_URL = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm";
const MODEL_URL = "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";

// Open the rear camera (falls back to whatever camera exists, e.g. on a laptop).
// deviceId: open that exact camera instead (used by sample B to switch lenses).
export async function startCamera(video, deviceId) {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    throw Object.assign(new Error("no getUserMedia"), { name: "NoCameraApi" });
  }
  if (video.srcObject) video.srcObject.getTracks().forEach((t) => t.stop());   // close the camera that was open
  const v = { width: { ideal: 1920 }, height: { ideal: 1440 } };              // 4:3 like the camera app
  if (deviceId) v.deviceId = { exact: deviceId };
  else v.facingMode = { ideal: "environment" };
  const stream = await navigator.mediaDevices.getUserMedia({ video: v, audio: false });
  video.srcObject = stream;
  await video.play();
  return stream;
}

// CPU only: on some phones the GPU mode returns frozen values.
// runningMode: "VIDEO" for the live camera, "IMAGE" for measuring a still picture.
// extra: more options, e.g. { outputFaceBlendshapes: true } for the expression scores.
export async function createLandmarker(runningMode = "VIDEO", extra = {}) {
  const fileset = await FilesetResolver.forVisionTasks(WASM_URL);
  return FaceLandmarker.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: MODEL_URL, delegate: "CPU" },
    runningMode,
    numFaces: 1,
    outputFacialTransformationMatrixes: true,   // head pose, used to judge the shooting angle
    ...extra,
  });
}

// Keep the screen from dimming while the camera is in use (ignored where unsupported).
export async function keepAwake() {
  try {
    if ("wakeLock" in navigator) await navigator.wakeLock.request("screen");
  } catch (e) { /* not important for a sample */ }
}

// Turn a camera / loading error into a sentence a tester can act on.
export function explainError(e) {
  const n = e && e.name;
  if (n === "NotAllowedError" || n === "SecurityError") {
    return "카메라 사용이 허용되지 않았어요. 주소창 왼쪽의 아이콘을 눌러 카메라를 '허용'으로 바꾼 뒤 새로고침해 주세요.";
  }
  if (n === "NotFoundError" || n === "OverconstrainedError") {
    return "이 기기에서 카메라를 찾지 못했어요.";
  }
  if (n === "NotReadableError") {
    return "다른 앱이 카메라를 쓰고 있어요. 카메라 앱이나 영상통화를 끄고 새로고침해 주세요.";
  }
  if (n === "NoCameraApi") {
    return "이 브라우저에서는 카메라를 쓸 수 없어요. 아이폰은 Safari, 삼성폰은 Chrome으로 열어 주세요.";
  }
  return "문제가 생겼어요. 새로고침해 주세요. (" + (e && e.message ? e.message : e) + ")";
}
