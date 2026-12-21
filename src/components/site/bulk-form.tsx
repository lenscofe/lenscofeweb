"use client";

import { startTransition, useActionState } from "react";
import { browserApi, toFormError } from "@/api/browser";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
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

/**
 * The bulk order form (at least 5 kg), used by the homepage section and the /business page.
 * `tone` "room" is for the coffee-coloured page: see-through fields on the room's colour.
 */
export function BulkForm({
  coffeeNames,
  tone = "light",
  onCoffee,
}: {
  coffeeNames: string[];
  tone?: "light" | "room";
  /** The coffee chosen in the form ("" = mixed). */
  onCoffee?: (name: string) => void;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(submitBulkRequest, {
    status: "idle",
  });
  const errors = state.status === "error" ? (state.fields ?? {}) : {};
  const room = tone === "room";

  if (state.status === "success")
    return (
      <p
        role="status"
        className={cn(
          "mt-8 rounded-2xl p-6 text-[17px] font-medium",
          room ? "bg-white/12" : "bg-mist",
        )}
      >
        {state.message}
      </p>
    );
  return (
    <form
      // `action` alone would empty the form after an error, and with it the order. It stays for a
      // submit before the page has loaded (React holds it, instead of the browser sending it).
      action={action}
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => action(data));
      }}
      className="mt-8 grid grid-cols-1 gap-3 md:grid-cols-2"
      noValidate
    >
      <Field tone={tone} label="Business name" error={errors.businessName}>
        <Input tone={tone} name="businessName" required autoComplete="organization" />
      </Field>
      <Field tone={tone} label="Your name (optional)" error={errors.contactName}>
        <Input tone={tone} name="contactName" autoComplete="name" />
      </Field>
      <Field tone={tone} label="Phone" error={errors.phone}>
        <Input
          tone={tone}
          name="phone"
          type="tel"
          required
          inputMode="tel"
          autoComplete="tel"
          placeholder="09…"
        />
      </Field>
      <Field tone={tone} label="Quantity (kg)" error={errors.quantityKg}>
        <Input
          tone={tone}
          name="quantityKg"
          type="number"
          min={5}
          step={1}
          required
          inputMode="numeric"
        />
      </Field>
      <Field tone={tone} label="Coffee" error={errors.coffeePreference}>
        <Select
          tone={tone}
          name="coffeePreference"
          defaultValue=""
          onChange={(e) => onCoffee?.(e.target.value)}
        >
          <option value="">Mixed / not sure</option>
          {coffeeNames.map((n) => (
            <option key={n}>{n}</option>
          ))}
        </Select>
      </Field>
      <Field tone={tone} label="Anything else? (optional)" error={errors.notes}>
        <Input tone={tone} name="notes" />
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
        <p
          role="alert"
          className={cn("text-[15px] md:col-span-2", room ? "text-[#ffc2b3]" : "text-red-600")}
        >
          {state.message}
        </p>
      )}
      <Button
        type="submit"
        variant={room ? "light" : "dark"}
        size="lg"
        disabled={pending}
        className="md:col-span-2 md:justify-self-start"
      >
        {pending ? "Sending…" : "Request a quote"}
      </Button>
    </form>
  );
}
