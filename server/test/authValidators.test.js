import test from "node:test";
import assert from "node:assert/strict";
import { loginSchema, registerSchema } from "../src/validators/auth.js";

test("registration validates and normalizes a valid account", () => {
  const result = registerSchema.parse({
    name: "  Alex Morgan  ",
    email: "  Alex@Example.COM ",
    password: "securepass123",
  });

  assert.equal(result.name, "Alex Morgan");
  assert.equal(result.email, "alex@example.com");
});

test("registration rejects a short password", () => {
  assert.throws(
    () =>
      registerSchema.parse({
        name: "Alex Morgan",
        email: "alex@example.com",
        password: "short",
      }),
    /Password must be at least 8 characters/,
  );
});

test("login rejects an invalid email", () => {
  assert.throws(
    () =>
      loginSchema.parse({
        email: "not-an-email",
        password: "securepass123",
      }),
  );
});
