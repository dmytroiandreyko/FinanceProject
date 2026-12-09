# Project rules

## UI components (shadcn/ui + Radix)

- Build new UI on shadcn/ui components (Radix primitives) instead of hand-made widgets.
- **Never rewrite or edit files in `src/components/ui/`.** They are shadcn/ui components and stay as they are.
  - Customize through props and `className` at the call site (merged with `cn()` from `src/lib/utils.ts`), or wrap them in a component outside `src/components/ui/`.
  - Need a component that isn't there yet? Add it as a new file in `src/components/ui/`; don't change existing ones.
