"use client";

import { Input } from "@/components/input";
import { Select } from "@/components/select";
import { businessTypeLabels } from "@/lib/brand/tokens";
import {
  TYPES_BY_CATEGORY,
  type BusinessCategory,
  type CategoryBusinessType,
} from "@/lib/category/types";
import {
  MAX_BUSINESS_NAME_LENGTH,
  MAX_TAGLINE_LENGTH,
} from "@/lib/validation";

export type BusinessDetailsValues = {
  name: string;
  businessType: CategoryBusinessType | "";
  tagline: string;
  /** Honeypot. Must stay empty; a value fails the whole submit generically. */
  companyWebsite: string;
};

type BusinessDetailsFormProps = {
  category: BusinessCategory;
  values: BusinessDetailsValues;
  errors: Record<string, string>;
  onChange: (patch: Partial<BusinessDetailsValues>) => void;
};

/**
 * Step 2: the basics. Only the fields needed to create the review page; the
 * category proof, address and registration details were removed so onboarding
 * stays short.
 */
export function BusinessDetailsForm({
  category,
  values,
  errors,
  onChange,
}: BusinessDetailsFormProps) {
  const types = TYPES_BY_CATEGORY[category];

  return (
    <div className="grid gap-lg">
      <Input
        label="Business name"
        name="business_name"
        autoComplete="organization"
        value={values.name}
        maxLength={MAX_BUSINESS_NAME_LENGTH}
        onChange={(event) => onChange({ name: event.target.value })}
        error={errors.business_name}
        hint="The name customers will see. Up to 100 characters."
        placeholder="Brew and Bean"
        className="h-12"
      />

      {category === "hotel" ? (
        <div>
          <p className="text-[13px] font-medium">Business type</p>
          <p className="mt-sm flex h-12 items-center rounded-control border border-black/10 bg-surface-muted px-md text-[14px]">
            Hotel
          </p>
          <p className="mt-xs text-[12px] text-ink-muted">
            Fixed by your category.
          </p>
        </div>
      ) : (
        <Select
          label="Business type"
          name="business_type"
          value={values.businessType}
          onChange={(event) =>
            onChange({
              businessType: event.target.value as BusinessDetailsValues["businessType"],
            })
          }
          error={errors.business_type}
          hint="Pick the closest type. You can change it inside this category later."
          className="h-12"
        >
          <option value="">Select a business type</option>
          {types.map((type) => (
            <option key={type} value={type}>
              {businessTypeLabels[type]}
            </option>
          ))}
        </Select>
      )}

      <Input
        label="Tagline"
        name="tagline"
        value={values.tagline}
        maxLength={MAX_TAGLINE_LENGTH}
        onChange={(event) => onChange({ tagline: event.target.value })}
        error={errors.tagline}
        hint="Optional. Up to 120 characters."
        placeholder="Welcome. Tell us about your place."
        className="h-12"
      />

      {/* Honeypot (G8). Visually hidden, never focusable, never announced. */}
      <div
        aria-hidden="true"
        className="absolute left-[-9999px] top-auto h-px w-px overflow-hidden"
      >
        <label htmlFor="company_website">Company website</label>
        <input
          id="company_website"
          name="company_website"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={values.companyWebsite}
          onChange={(event) => onChange({ companyWebsite: event.target.value })}
        />
      </div>
    </div>
  );
}
