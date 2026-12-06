"use client";

import { useActionState } from "react";
import { browserApi, toFormError } from "@/api/browser";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import type { SectionContentMap } from "@/api/types";
import { spacing } from "@/lib/design";
import { cn } from "@/lib/utils";

type FormState =
  | { status: "idle" }
  | { status: "error"; message: string; fields?: Record<string, string> }
  | { status: "success"; message: string };

async function submitBulkRequest(_prev: FormState, formData: FormData): Promise<FormState> {
  const text = (name: string) => String(formData.get(name) ?? "").trim();
  try {
    const { data, error, response } = await browserApi.POST("/v1/bulk-requests", {
      body: {
        businessName: text("businessName"),
        contactName: text("contactName") || undefined,
        phone: text("phone"),
        quantityKg: Number(text("quantityKg") || 0),
        coffeePreference: text("coffeePreference") || undefined,
        notes: text("notes") || undefined,
        website: text("website") || undefined,
      },
    });
    if (data)
      return {
        status: "success",
        message: "Thanks! We'll call you within one business day with a quote.",
      };
    return {
      status: "error",
      ...toFormError(error, response, [
        "businessName",
        "contactName",
        "phone",
        "quantityKg",
        "coffeePreference",
        "notes",
      ]),
    };
  } catch {
    return { status: "error", ...toFormError(undefined) };
  }
}

export function BusinessSection({
  content,
  coffeeNames,
}: {
  content: SectionContentMap["business"];
  coffeeNames: string[];
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(submitBulkRequest, {
    status: "idle",
  });
  const errors = state.status === "error" ? (state.fields ?? {}) : {};

  return (
    <section id="business" className="bg-mist text-graphite scroll-mt-12 px-2.5 py-2.5 md:p-3">
      <div
        className={cn(
          "flex flex-col gap-4 bg-white px-6 md:px-14",
          spacing(content.design, "py-14 md:py-20"),
        )}
      >
        <div className="mx-auto w-full max-w-[880px]">
          <p className="text-accent-strong text-[15px] font-semibold md:text-[17px]">
            {content.eyebrow}
          </p>
          <h2 className="mt-3 text-[calc(clamp(36px,5vw,48px)*var(--hs,1))] leading-[1.05] font-bold tracking-[-0.035em]">
            {content.title}
          </h2>
          {content.text && (
            <p className="text-fog mt-3 max-w-[560px] text-[17px] leading-relaxed md:text-[19px]">
              {content.text}
            </p>
          )}

          {state.status === "success" ? (
            <p role="status" className="bg-mist mt-8 rounded-2xl p-6 text-[17px] font-medium">
              {state.message}
            </p>
          ) : (
            <form action={action} className="mt-8 grid grid-cols-1 gap-3 md:grid-cols-2" noValidate>
              <Field label="Business name" error={errors.businessName}>
                <Input name="businessName" required autoComplete="organization" />
              </Field>
              <Field label="Your name (optional)" error={errors.contactName}>
                <Input name="contactName" autoComplete="name" />
              </Field>
              <Field label="Phone" error={errors.phone}>
                <Input
                  name="phone"
                  type="tel"
                  required
                  inputMode="tel"
                  autoComplete="tel"
                  placeholder="09…"
                />
              </Field>
              <Field label="Quantity (kg)" error={errors.quantityKg}>
                <Input
                  name="quantityKg"
                  type="number"
                  min={5}
                  step={1}
                  required
                  inputMode="numeric"
                />
              </Field>
              <Field label="Coffee" error={errors.coffeePreference}>
                <Select name="coffeePreference" defaultValue="">
                  <option value="">Mixed / not sure</option>
                  {coffeeNames.map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Anything else? (optional)" error={errors.notes}>
                <Input name="notes" />
              </Field>
              {/* Honeypot, hidden from people and screen readers */}
              <input
                type="text"
                name="website"
                tabIndex={-1}
                autoComplete="off"
                aria-hidden
                className="hidden"
              />
              {state.status === "error" && (
                <p role="alert" className="text-[15px] text-red-600 md:col-span-2">
                  {state.message}
                </p>
              )}
              <Button
                type="submit"
                variant="dark"
                size="lg"
                disabled={pending}
                className="md:col-span-2 md:justify-self-start"
              >
                {pending ? "Sending…" : "Request a quote"}
              </Button>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
