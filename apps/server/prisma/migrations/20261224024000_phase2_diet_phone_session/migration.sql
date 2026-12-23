-- AlterEnum
BEGIN;
CREATE TYPE "DietType_new" AS ENUM ('jain', 'veg', 'eggetarian', 'nonveg');
ALTER TABLE "public"."user_profiles" ALTER COLUMN "diet" DROP DEFAULT;
ALTER TABLE "user_profiles" ALTER COLUMN "diet" TYPE "DietType_new" USING ("diet"::text::"DietType_new");
ALTER TYPE "DietType" RENAME TO "DietType_old";
ALTER TYPE "DietType_new" RENAME TO "DietType";
DROP TYPE "public"."DietType_old";
ALTER TABLE "user_profiles" ALTER COLUMN "diet" SET DEFAULT 'nonveg';
COMMIT;

-- AlterEnum
ALTER TYPE "TokenSource" ADD VALUE 'SESSION';

-- AlterTable
ALTER TABLE "user_profiles" ADD COLUMN     "phone" TEXT;

