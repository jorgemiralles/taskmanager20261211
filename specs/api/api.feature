Feature: Tasks API
  As a developer of a client for the task management application
  I want an HTTP API to create, read, update and delete tasks
  So that tasks can be kept in a shared database instead of a single browser

  Each task has a title, a date, a description and a status.

  Background:
    Given the API is running with an empty database

  # --- Create ---

  Scenario: Create a task through the API
    When I send a POST request to "/api/tasks" with:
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
    And the response should have a "Location" header for the task
    And the task should be stored in the database

  Scenario: Description and status are optional when creating a task
    When I send a POST request to "/api/tasks" with:
      | title | Write project plan |
      | date  | 2026-12-15         |
    Then the response status should be 201
    And the response should be a task with:
      | title       | Write project plan |
      | date        | 2026-12-15         |
      | description |                    |
      | status      | Pending            |

  Scenario Outline: Reject an invalid new task
    When I send a POST request to "/api/tasks" with:
      | title  | <title>  |
      | date   | <date>   |
      | status | <status> |
    Then the response status should be 400
    And the response should contain the error "<error>"
    And the database should contain 0 tasks

    Examples:
      | title         | date       | status  | error             |
      |               | 2026-12-15 | Pending | Title is required |
      | Review budget |            | Pending | Date is required  |
      | Review budget | 2026-13-45 | Pending | Date is invalid   |
      | Review budget | 2026-12-15 | Blocked | Status is invalid |

  Scenario: Report every validation error at once
    When I send a POST request to "/api/tasks" with:
      | title | |
      | date  | 2026-02-30 |
    Then the response status should be 400
    And the response should contain the error "Title is required"
    And the response should contain the error "Date is invalid"

  Scenario: Reject a body that is not valid JSON
    When I send a POST request to "/api/tasks" with the raw body "{not json"
    Then the response status should be 400
    And the response should contain the error "Request body must be valid JSON"

  # --- Read ---

  Scenario: List tasks in date order
    Given the API has the following tasks:
      | title              | date       | description       | status      |
      | Write project plan | 2026-12-15 | Draft the Q1 plan | Pending     |
      | Review budget      | 2026-12-18 | Check Q1 budget   | In Progress |
      | Send report        | 2026-12-10 | Monthly report    | Done        |
    When I send a GET request to "/api/tasks"
    Then the response status should be 200
    And the response should list the tasks "Send report, Write project plan, Review budget" in order

  Scenario: List tasks when there are none
    When I send a GET request to "/api/tasks"
    Then the response status should be 200
    And the response should be an empty list

  Scenario: Get one task
    Given the API has a task titled "Send report"
    When I send a GET request for the task "Send report"
    Then the response status should be 200
    And the response should be a task with:
      | title | Send report |

  # --- Update ---

  Scenario: Update a task
    Given the API has a task titled "Send report"
    When I send a PUT request for the task "Send report" with:
      | title       | Send annual report |
      | date        | 2026-12-31         |
      | description | Final figures      |
      | status      | Done               |
    Then the response status should be 200
    And the response should be a task with:
      | title       | Send annual report |
      | date        | 2026-12-31         |
      | description | Final figures      |
      | status      | Done               |
    And the task should keep its id and creation time

  Scenario: Reject an invalid update
    Given the API has a task titled "Send report"
    When I send a PUT request for the task "Send report" with:
      | title  |            |
      | date   | 2026-12-31 |
      | status | Done       |
    Then the response status should be 400
    And the response should contain the error "Title is required"
    And the stored task "Send report" should be unchanged

  # --- Delete ---

  Scenario: Delete a task through the API
    Given the API has a task titled "Send report"
    When I send a DELETE request for the task "Send report"
    Then the response status should be 204
    And the database should contain 0 tasks

  # --- Unknown tasks ---

  Scenario Outline: Unknown task ids are not found
    When I send a <method> request for the task id "<id>"
    Then the response status should be 404
    And the response should contain the error "Task not found"

    Examples:
      | method | id                                   |
      | GET    | 00000000-0000-4000-8000-000000000000 |
      | PUT    | 00000000-0000-4000-8000-000000000000 |
      | DELETE | 00000000-0000-4000-8000-000000000000 |
      | GET    | not-a-real-id                        |

  # --- Documentation ---

  Scenario: Get the OpenAPI document
    When I send a GET request to "/api/openapi.json"
    Then the response status should be 200
    And the response should be a valid OpenAPI document
    And the document should describe exactly the endpoints of the API
