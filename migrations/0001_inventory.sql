CREATE TABLE `item_events` (
	`id` text PRIMARY KEY NOT NULL,
	`household_id` text NOT NULL,
	`item_id` text NOT NULL,
	`actor_member_id` text NOT NULL,
	`type` text NOT NULL,
	`metadata` text,
	`occurred_at` integer NOT NULL,
	FOREIGN KEY (`household_id`,`item_id`) REFERENCES `items`(`household_id`,`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`household_id`,`actor_member_id`) REFERENCES `household_members`(`household_id`,`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `item_events_item_idx` ON `item_events` (`item_id`,`occurred_at`);--> statement-breakpoint
CREATE TABLE `item_photos` (
	`id` text PRIMARY KEY NOT NULL,
	`household_id` text NOT NULL,
	`item_id` text NOT NULL,
	`uploaded_by_member_id` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`household_id`,`item_id`) REFERENCES `items`(`household_id`,`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `item_photos_item_idx` ON `item_photos` (`item_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `items` (
	`id` text PRIMARY KEY NOT NULL,
	`household_id` text NOT NULL,
	`name` text NOT NULL,
	`search_name` text NOT NULL,
	`category` text NOT NULL,
	`owner_type` text NOT NULL,
	`owner_member_id` text,
	`place_id` text,
	`quantity` integer NOT NULL,
	`condition` text NOT NULL,
	`lifecycle` text DEFAULT 'active' NOT NULL,
	`availability` text DEFAULT 'unknown' NOT NULL,
	`decision` text DEFAULT 'unevaluated' NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`location_updated_at` integer,
	`location_confirmed_at` integer,
	`created_by_member_id` text NOT NULL,
	`creation_request_id` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`archived_at` integer,
	FOREIGN KEY (`household_id`) REFERENCES `households`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`household_id`,`place_id`) REFERENCES `places`(`household_id`,`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`household_id`,`owner_member_id`) REFERENCES `household_members`(`household_id`,`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`household_id`,`created_by_member_id`) REFERENCES `household_members`(`household_id`,`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "items_name_check" CHECK(length(trim("items"."name")) > 0),
	CONSTRAINT "items_quantity_check" CHECK("items"."quantity" > 0 and typeof("items"."quantity") = 'integer'),
	CONSTRAINT "items_owner_check" CHECK(("items"."owner_type" = 'personal') = ("items"."owner_member_id" is not null)),
	CONSTRAINT "items_archived_check" CHECK(("items"."lifecycle" = 'archived') = ("items"."archived_at" is not null))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `items_scope_idx` ON `items` (`household_id`,`id`);--> statement-breakpoint
CREATE UNIQUE INDEX `items_creation_request_idx` ON `items` (`created_by_member_id`,`creation_request_id`);--> statement-breakpoint
CREATE INDEX `items_recent_idx` ON `items` (`household_id`,`lifecycle`,`updated_at`);--> statement-breakpoint
CREATE INDEX `items_place_idx` ON `items` (`household_id`,`place_id`);--> statement-breakpoint
CREATE TABLE `places` (
	`id` text PRIMARY KEY NOT NULL,
	`household_id` text NOT NULL,
	`parent_id` text,
	`type` text NOT NULL,
	`name` text NOT NULL,
	`creation_request_id` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`household_id`) REFERENCES `households`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`household_id`,`parent_id`) REFERENCES `places`(`household_id`,`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "places_name_check" CHECK(length(trim("places"."name")) > 0),
	CONSTRAINT "places_type_check" CHECK(("places"."type" = 'room' and "places"."parent_id" is null) or ("places"."type" in ('storage', 'section') and "places"."parent_id" is not null))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `places_scope_idx` ON `places` (`household_id`,`id`);--> statement-breakpoint
CREATE UNIQUE INDEX `places_creation_request_idx` ON `places` (`household_id`,`creation_request_id`);--> statement-breakpoint
CREATE INDEX `places_parent_idx` ON `places` (`household_id`,`parent_id`);