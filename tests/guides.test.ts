/**
 * Unit tests for the Swiggy address-change guide JSON and loader helpers.
 */
import { describe, expect, it } from "vitest";
import { getStep, swiggyChangeAddressGuide } from "@/lib/guides";

describe("swiggyChangeAddressGuide", () => {
  it("loads metadata and all 4 ordered steps", () => {
    expect(swiggyChangeAddressGuide.app_id).toBe("swiggy");
    expect(swiggyChangeAddressGuide.guide_id).toBe("swiggy_change_address");
    expect(swiggyChangeAddressGuide.guide_version).toBe("1.2");
    expect(swiggyChangeAddressGuide.steps).toHaveLength(4);
    expect(swiggyChangeAddressGuide.start_phrases.length).toBeGreaterThan(0);
  });

  it("links step_01 through step_04 cleanly and supports getStep()", () => {
    const s1 = getStep(swiggyChangeAddressGuide, "step_01");
    const s2 = getStep(swiggyChangeAddressGuide, "step_02");
    const s3 = getStep(swiggyChangeAddressGuide, "step_03");
    const s4 = getStep(swiggyChangeAddressGuide, "step_04");

    expect(s1?.screen).toBe("swiggy_home");
    expect(s1?.target).toBe("location_header");
    expect(s1?.next_step).toBe("step_02");
    expect(s1?.instruction_text.en).toMatch(
      /Tell me when it's done, or tell me what you see\.$/
    );

    expect(s2?.screen).toBe("address_list");
    expect(s2?.target).toBe("add_address_btn");
    expect(s2?.instruction_text.ta).toContain("'Add New Address'");
    expect(s2?.instruction_text.hi).toContain("'Add New Address'");

    expect(s3?.screen).toBe("address_form");
    expect(s3?.target).toBe("confirm_location_btn");

    expect(s4?.screen).toBe("address_form");
    expect(s4?.target).toBe("save_address_btn");
    expect(s4?.next_step).toBeNull();

    expect(getStep(swiggyChangeAddressGuide, "missing_step")).toBeUndefined();
  });
});
