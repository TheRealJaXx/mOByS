/**
 * Lightweight OpenGL ES 2.0 / WebGL 1.0 GLSL shaders for real-time UVC video color correction
 * and zero-copy scene layer compositing. Zero AI, minimal ALU cost for entry-level devices.
 */

export const VERTEX_SHADER_SOURCE = `
attribute vec2 aPosition;
attribute vec2 aTexCoord;

uniform vec2 uScale;
uniform vec2 uTranslate;
uniform vec4 uCrop; // left, top, right, bottom in [0..1]

varying vec2 vTexCoord;

void main() {
  vec2 pos = aPosition * uScale + uTranslate;
  gl_Position = vec4(pos, 0.0, 1.0);

  // Remap [0..1] UV into cropped sub-rect
  float uMin = uCrop.x;
  float vMin = uCrop.y;
  float uMax = 1.0 - uCrop.z;
  float vMax = 1.0 - uCrop.w;
  vTexCoord = vec2(
    mix(uMin, uMax, aTexCoord.x),
    mix(vMin, vMax, aTexCoord.y)
  );
}
`;

export const FRAGMENT_SHADER_SOURCE = `
precision mediump float;

uniform sampler2D uTexture;
uniform int uRangeMode;   // 0 = Auto (passthrough), 1 = Limited 16-235 expand, 2 = Full 0-255 normalize
uniform float uBrightness;
uniform float uContrast;
uniform float uSaturation;
uniform float uGamma;
uniform float uOpacity;

varying vec2 vTexCoord;

void main() {
  vec4 tex = texture2D(uTexture, vTexCoord);
  vec3 c = tex.rgb;

  // Color Range Fix
  if (uRangeMode == 1) {
    // Expand Limited (16-235) studio swing to Full (0-255)
    c = clamp((c - 0.062745) * 1.164383, 0.0, 1.0);
  } else if (uRangeMode == 2) {
    // Safe Full 0-255 remap (slight toe clamp for crushed cheap HDMI capture dongles)
    c = clamp(c, 0.0, 1.0);
  }

  // Brightness
  c = c + vec3(uBrightness);

  // Contrast around mid-grey (0.5)
  c = (c - 0.5) * uContrast + 0.5;

  // Saturation (BT.709 luminance)
  float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(luma), c, uSaturation);

  // Gamma correction
  c = clamp(c, 0.0, 1.0);
  float invGamma = 1.0 / max(uGamma, 0.1);
  c = pow(c, vec3(invGamma));

  gl_FragColor = vec4(c, tex.a * uOpacity);
}
`;
