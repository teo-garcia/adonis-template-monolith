.DEFAULT_GOAL := help
.PHONY: help dev build start start-prod check lint-es lint-es-check lint-ts format format-check test test-functional test-unit coverage db-migrate db-deploy db-rollback db-seed db-status docs-generate

help: ## Show available commands
	@awk 'BEGIN {FS = ":.*## "} /^[a-zA-Z0-9_-]+:.*## / {printf "%-20s %s\n", $$1, $$2}' $(MAKEFILE_LIST)

dev: ## Start the development server
	pnpm dev

build: ## Build the application
	pnpm build

start: ## Start the application
	pnpm start

start-prod: ## Start the production application
	pnpm start:prod

check: ## Run the project checks
	pnpm check

lint-es: ## Lint and fix
	pnpm lint:es

lint-es-check: ## Check lint
	pnpm lint:es:check

lint-ts: ## Check types
	pnpm lint:ts

format: ## Format files
	pnpm format

format-check: ## Check formatting
	pnpm format:check

test: ## Run tests
	pnpm test

test-functional: ## Run functional tests
	pnpm test:functional

test-unit: ## Run unit tests
	pnpm test:unit

coverage: ## Run tests with coverage
	pnpm coverage

db-migrate: ## Apply development migrations
	pnpm db:migrate

db-deploy: ## Apply production migrations
	pnpm db:deploy

db-rollback: ## Roll back the latest migration
	pnpm db:rollback

db-seed: ## Seed the database
	pnpm db:seed

db-status: ## Show migration status
	pnpm db:status

docs-generate: ## Generate documentation
	pnpm docs:generate
