Feature: API documentation page
  As a developer of a client for the task management application
  I want to see and try every API endpoint on a web page
  So that I can learn the API without reading its code

  Background:
    Given I am on the API documentation page

  Scenario: See every endpoint
    Then I should see the documentation title "Task Manager API"
    And the documentation should list these endpoints:
      | method | path            | summary        |
      | GET    | /api/tasks      | List all tasks |
      | POST   | /api/tasks      | Create a task  |
      | GET    | /api/tasks/{id} | Get a task     |
      | PUT    | /api/tasks/{id} | Update a task  |
      | DELETE | /api/tasks/{id} | Delete a task  |

  Scenario: Try an endpoint from the page
    Given the API has a task titled "Send report"
    When I try the endpoint "List all tasks"
    Then the documentation should show a response with status 200
    And the documentation should show a response containing "Send report"
