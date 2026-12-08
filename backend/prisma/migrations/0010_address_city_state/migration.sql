-- Delivery anywhere in India: the address gets a city and a state.
ALTER TABLE "Customer" ADD COLUMN     "city" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "state" TEXT NOT NULL DEFAULT '';

-- Everyone with an address so far is in Mumbai.
UPDATE "Customer" SET "city" = 'Mumbai', "state" = 'Maharashtra' WHERE "address" <> '';

-- Structured addresses get the state in their rider line too, in the new format.
UPDATE "Customer" SET "address" = regexp_replace("address", 'Mumbai ([0-9]{6})$', 'Mumbai, Maharashtra \1')
WHERE "pincode" <> '' AND "address" ~ 'Mumbai [0-9]{6}$';
