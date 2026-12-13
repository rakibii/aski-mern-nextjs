import UserModel from "../models/User.js";

// "Ashikur Jaman Rakib" -> "ashikur-jaman-rakib"
export const slugifyName = (name) => {
  const slug = String(name || "")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "");
  return slug || "tutor";
};

const isDuplicateKey = (error) => error?.code === 11000;

/**
 * Gives a tutor a stable, unique, name-based link slug the first time it is
 * needed. Same names get one extra character: ashikur-jaman-rakib, ashikur-jaman-rakib2 ...
 * Once set it never changes, so shared links keep working after a rename.
 */
export const ensureTutorSlug = async (userId) => {
  const user = await UserModel.findById(userId).select("name publicSlug").lean();
  if (!user) return null;
  if (user.publicSlug) return user.publicSlug;

  const base = slugifyName(user.name);
  // Same name: add just one character (ashikur-jaman-rakib2 ... rakib9);
  // only past nine namesakes does it grow to two digits.
  const candidates = [base];
  for (let n = 2; n <= 99; n += 1) candidates.push(`${base}${n}`);
  candidates.push(`${base}${Math.random().toString(36).slice(2, 6)}`);

  for (const candidate of candidates) {
    // Mongo ObjectId-looking slugs would be read as ids, so skip them.
    if (/^[0-9a-f]{24}$/.test(candidate)) continue;
    const taken = await UserModel.exists({ publicSlug: candidate });
    if (taken) continue;
    try {
      const updated = await UserModel.findOneAndUpdate(
        { _id: userId, publicSlug: { $in: [null, ""] } },
        { $set: { publicSlug: candidate } },
        { new: true, projection: { publicSlug: 1 } }
      ).lean();
      if (updated?.publicSlug) return updated.publicSlug;
      // Someone set it meanwhile (e.g. a second tab); return what is stored.
      const current = await UserModel.findById(userId).select("publicSlug").lean();
      if (current?.publicSlug) return current.publicSlug;
    } catch (error) {
      if (!isDuplicateKey(error)) throw error;
    }
  }
  return null;
};
