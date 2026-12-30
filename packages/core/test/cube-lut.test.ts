import { describe, expect, test } from "bun:test";
import { parseCubeLut } from "../src/cube-lut";

const VALID_2X2X2_CRLF = [
  "# generated test lut",
  'TITLE "Identity 2"',
  "",
  "LUT_3D_SIZE 2",
  "DOMAIN_MIN 0 0 0",
  "DOMAIN_MAX 1 1 1",
  "0 0 0",
  "1 0 0",
  "0 1 0",
  "1 1 0",
  "0 0 1",
  "1 0 1",
  "0 1 1",
  "1 1 1",
].join("\r\n");

describe("parseCubeLut", () => {
  test("parses valid 3D .cube with comments, TITLE, domain, and CRLF", () => {
    const lut = parseCubeLut(VALID_2X2X2_CRLF);
    expect(lut.size).toBe(2);
    expect(lut.title).toBe("Identity 2");
    expect(lut.data.length).toBe(2 * 2 * 2 * 4);
    expect(Array.from(lut.data.slice(4, 8))).toEqual([1, 0, 0, 1]);
  });

  test("rejects 1D LUTs explicitly", () => {
    expect(() => parseCubeLut("LUT_1D_SIZE 2\n0 0 0\n1 1 1")).toThrow(/1D/i);
  });

  test("rejects missing LUT_3D_SIZE", () => {
    expect(() => parseCubeLut("0 0 0\n1 1 1")).toThrow(/LUT_3D_SIZE/i);
  });

  test("rejects wrong entry count", () => {
    expect(() => parseCubeLut("LUT_3D_SIZE 2\n0 0 0\n1 0 0")).toThrow(/expected 8/i);
  });
});
