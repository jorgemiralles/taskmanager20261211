Feature: Task REST API
  As a developer integrating with the task manager
  I want an HTTP API to create, read, update and delete tasks
  So that other programs can manage tasks stored in a shared database

  The API is described by an OpenAPI 3.1 document and is served under /api by the same
  web server that serves the web app. Tasks are stored in PostgreSQL.

  # --- Create ---

  Scenario: Create a task with all fields
    When I create a task through the API with:
      | title       | Write project plan            |
      | date        | 2026-12-15                    |
      | description | Draft the plan for Q1 roadmap |
      | status      | In Progress                   |
    Then the response status should be 201
    And the response should be a task with:
      | title       | Write project plan            |
      | date        | 2026-12-15                    |
      | description | Draft the plan for Q1 roadmap |
      | status      | In Progress                   |
    And the response "Location" header should point to the new task

  Scenario: Optional fields get their defaults
    When I create a task through the API with:
      | title | Send report |
      | date  | 2026-12-10  |
    Then the response status should be 201
    And the response should be a task with:
      | title       | Send report |
      | date        | 2026-12-10  |
      | description |             |
      | status      | Pending     |

  Scenario Outline: Reject a task with invalid fields
    When I create a task through the API with:
      | title  | <title>  |
      | date   | <date>   |
      | status | <status> |
    Then the response status should be 400
    And the response should contain the error "<error>" for the field "<field>"
    And no task titled "<title>" should exist

    Examples:
      | title         | date       | status   | field  | error             |
      |               | 2026-12-15 | Pending  | title  | Title is required |
      | Review budget | 2026-13-45 | Pending  | date   | Date is invalid   |
      | Review budget | 2026-12-15 | Archived | status | Status is invalid |

  Scenario: Reject a request body that is not valid JSON
    When I send "POST" to "/api/tasks" with the body "{not json"
    Then the response status should be 400
    And the response should contain the error "Request body must be a JSON object"

  # --- Read ---

  Scenario: List tasks in date order
    Given the following tasks exist in the API:
      | title         | date       | description     | status      |
      | Review budget | 2026-12-18 | Check Q1 budget | In Progress |
      | Send report   | 2026-12-10 | Monthly report  | Done        |
    When I list the tasks through the API
    Then the response status should be 200
    And the list should contain "Send report" before "Review budget"

  Scenario: Get a task by id
    Given a task titled "Write project plan" exists in the API
    When I get the task "Write project plan" through the API
    Then the response status should be 200
    And the response should be a task with:
      | title | Write project plan |

  Scenario: Get a task that does not exist
    When I send "GET" to "/api/tasks/00000000-0000-4000-8000-000000000000"
    Then the response status should be 404
    And the response should contain the error "Task not found"

  # --- Update ---

  Scenario: Update a task
    Given a task titled "Write project plan" exists in the API
    When I update the task "Write project plan" through the API with:
      | title       | Write final plan |
      | date        | 2026-12-20       |
      | description | Ready for review |
      | status      | Done             |
    Then the response status should be 200
    And the response should be a task with:
      | title       | Write final plan |
      | date        | 2026-12-20       |
      | description | Ready for review |
      | status      | Done             |
    And getting the task again should return the title "Write final plan"

  Scenario: Reject an update with invalid fields
    Given a task titled "Write project plan" exists in the API
    When I update the task "Write project plan" through the API with:
      | title |            |
      | date  | 2026-12-20 |
    Then the response status should be 400
    And the response should contain the error "Title is required" for the field "title"
    And getting the task again should return the title "Write project plan"

  Scenario: Update a task that does not exist
    When I send "PUT" to "/api/tasks/00000000-0000-4000-8000-000000000000" with:
      | title | Ghost task |
      | date  | 2026-12-20 |
    Then the response status should be 404
    And the response should contain the error "Task not found"

  # --- Delete ---

  Scenario: Delete a task
    Given a task titled "Send report" exists in the API
    When I delete the task "Send report" through the API
    Then the response status should be 204
    And getting the task again should return status 404

  Scenario: Delete a task that does not exist
    When I send "DELETE" to "/api/tasks/00000000-0000-4000-8000-000000000000"
    Then the response status should be 404
    And the response should contain the error "Task not found"

  # --- Contract and hosting ---

  Scenario: The OpenAPI document describes every operation
    When I send "GET" to "/api/openapi.json"
    Then the response status should be 200
    And the OpenAPI document should have version "3.1.0"
    And the OpenAPI document should describe:
      | method | path            |
      | get    | /tasks          |
      | post   | /tasks          |
      | get    | /tasks/{id}     |
      | put    | /tasks/{id}     |
      | delete | /tasks/{id}     |

  Scenario: Unknown API paths return a JSON error
    When I send "GET" to "/api/nothing-here"
    Then the response status should be 404
    And the response should contain the error "Not found"

  Scenario: The same server serves the web app
    When I send "GET" to "/"
    Then the response status should be 200
    And the response should be HTML containing "Task Manager"
