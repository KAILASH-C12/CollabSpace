import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { User } from "../models/User.js";
import { httpError } from "../utils/httpError.js";
import { loginSchema, registerSchema } from "../validators/auth.js";

function publicUser(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    avatar: user.avatar,
    createdAt: user.createdAt,
  };
}

function createToken(user) {
  if (!env.jwtSecret) {
    throw httpError(500, "SERVER_CONFIG_ERROR", "JWT_SECRET is not configured");
  }

  return jwt.sign({ sub: user._id.toString() }, env.jwtSecret, {
    expiresIn: "7d",
  });
}

export async function register(req, res, next) {
  try {
    const data = registerSchema.parse(req.body);
    const exists = await User.findOne({ email: data.email }).lean();

    if (exists) {
      throw httpError(409, "EMAIL_IN_USE", "An account with this email already exists");
    }

    const passwordHash = await User.hashPassword(data.password);
    const user = await User.create({
      name: data.name,
      email: data.email,
      passwordHash,
    });

    res.status(201).json({
      success: true,
      data: {
        token: createToken(user),
        user: publicUser(user),
      },
    });
  } catch (error) {
    if (error?.code === 11000) {
      return next(
        httpError(
          409,
          "EMAIL_IN_USE",
          "An account with this email already exists",
        ),
      );
    }
    next(error);
  }
}

export async function login(req, res, next) {
  try {
    const data = loginSchema.parse(req.body);
    const user = await User.findOne({ email: data.email }).select("+passwordHash");

    if (!user || !(await user.verifyPassword(data.password))) {
      throw httpError(401, "INVALID_CREDENTIALS", "Invalid email or password");
    }

    res.json({
      success: true,
      data: {
        token: createToken(user),
        user: publicUser(user),
      },
    });
  } catch (error) {
    next(error);
  }
}

export function me(req, res) {
  res.json({
    success: true,
    data: { user: publicUser(req.user) },
  });
}
