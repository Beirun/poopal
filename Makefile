# Local development shortcuts, like the team's other project. See README.md.
#
#   make up       build and start everything in the background, wait until it is ready, print the addresses
#   make down     stop everything, keeping the data
#   make reset    delete the data and start again with the sample data
#
# `up` and `reset` take SERVICES=... to start only some services and what they need (CI: SERVICES=api).
# Tabs matter in this file. Every recipe line begins with a literal tab.

# -include, not include: make help works before .env exists. Moved ports in .env show in the addresses.
-include .env
export

SERVICES ?=

.DEFAULT_GOAL := help
.PHONY: help up down reset logs ps

# firstword: -include above appends .env to MAKEFILE_LIST.
help: ## Show this help
	@grep -E '^[a-z-]+:.*?## ' $(firstword $(MAKEFILE_LIST)) | awk -F':.*?## ' '{printf "  \033[36m%-6s\033[0m %s\n", $$1, $$2}'

up: ## Build and start the whole stack in the background
	docker compose up -d --build --wait $(SERVICES)
	@echo "web     http://localhost:$(or $(WEB_PORT),1420)"
	@echo "api     http://localhost:$(or $(API_PORT),8787)/openapi.json"
	@echo "mailpit http://localhost:$(or $(MAILPIT_PORT),8025)"
	@echo "minio   http://localhost:$(or $(S3_CONSOLE_PORT),9001)"

down: ## Stop the stack, keeping data
	docker compose down

reset: ## Delete all data, then start again with the sample data
	docker compose down -v
	@$(MAKE) --no-print-directory up

logs: ## Follow the API and app logs
	docker compose logs -f api web

ps: ## Show service status
	@docker compose ps -a --format 'table {{.Name}}\t{{.Service}}\t{{.State}}\t{{.Status}}'
