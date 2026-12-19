Feature: Task administration
  As a user of the task management application
  I want to create, view and delete tasks
  So that I can keep track of the work I need to do

  Each task has a title, a date, a description and a status.
  New tasks are entered in a pop-up dialog shown over the task list.

  Background:
    Given I am on the task list page

  # --- Create ---

  Scenario: Create a task with all fields
    When I create a task with the following details:
      | title       | Write project plan            |
      | date        | 2026-12-15                    |
      | description | Draft the plan for Q1 roadmap |
      | status      | Pending                       |
    Then the new task pop-up should be closed
    And I should see a confirmation that the task was created
    And the task list should contain a task titled "Write project plan"

  Scenario: Create a task without a title
    When I create a task with the following details:
      | title       |                     |
      | date        | 2026-12-15          |
      | description | Task with no title  |
      | status      | Pending             |
    Then I should see the error "Title is required"
    And the new task pop-up should still be open
    And the task should not be created

  Scenario: Create a task with an invalid date
    When I create a task with the following details:
      | title       | Review budget |
      | date        | 2026-13-45    |
      | description | Q1 budget     |
      | status      | Pending       |
    Then I should see the error "Date is invalid"
    And the new task pop-up should still be open
    And the task should not be created

  Scenario: Open the new task pop-up
    When I click "+ New task"
    Then I should see the new task pop-up
    And the pop-up should have the fields "Title", "Date", "Description" and "Status"
    And the status should default to "Pending"
    And the task list should be visible behind the pop-up

  Scenario: Cancel creating a task
    When I click "+ New task"
    And I enter the title "Abandoned task"
    And I click "Cancel"
    Then the new task pop-up should be closed
    And the task should not be created

  Scenario: Close the new task pop-up with the Escape key
    When I click "+ New task"
    And I enter the title "Abandoned task"
    And I press Escape
    Then the new task pop-up should be closed
    And the task should not be created

  Scenario: The pop-up is empty when opened again
    When I click "+ New task"
    And I enter the title "Abandoned task"
    And I click "Cancel"
    And I click "+ New task"
    Then the title field should be empty

  # --- View ---

  Scenario: View the list of tasks
    Given the following tasks exist:
      | title              | date       | description         | status      |
      | Write project plan | 2026-12-15 | Draft the Q1 plan   | Pending     |
      | Review budget      | 2026-12-18 | Check Q1 budget     | In Progress |
      | Send report        | 2026-12-10 | Monthly report      | Done        |
    When I view the task list
    Then I should see 3 tasks
    And each task should show its title, date and status

  Scenario: View the details of a task
    Given a task exists with the following details:
      | title       | Write project plan |
      | date        | 2026-12-15         |
      | description | Draft the Q1 plan  |
      | status      | Pending            |
    When I open the task "Write project plan"
    Then I should see the title "Write project plan"
    And I should see the date "2026-12-15"
    And I should see the description "Draft the Q1 plan"
    And I should see the status "Pending"

  Scenario: View an empty task list
    Given no tasks exist
    When I view the task list
    Then I should see the message "No tasks yet"

  # --- Delete ---

  Scenario: Delete a task
    Given a task titled "Send report" exists
    When I delete the task "Send report"
    And I confirm the deletion
    Then I should see a confirmation that the task was deleted
    And the task list should not contain a task titled "Send report"

  Scenario: Cancel deleting a task
    Given a task titled "Send report" exists
    When I delete the task "Send report"
    And I cancel the deletion
    Then the task list should contain a task titled "Send report"

  # --- Shared storage ---

  Scenario: Tasks are shared between browsers
    When I create a task with the following details:
      | title  | Write project plan |
      | date   | 2026-12-15         |
      | status | Pending            |
    And I open the app in another browser
    Then the other browser should list a task titled "Write project plan"

  # --- Connection errors ---

  Scenario: Show an error when tasks cannot be loaded
    Given the server cannot be reached
    When I view the task list
    Then I should see the error "Could not load tasks"
    And I should not see the message "No tasks yet"

  Scenario: Keep the pop-up open when the task cannot be saved
    Given the server cannot be reached
    When I create a task with the following details:
      | title  | Write project plan |
      | date   | 2026-12-15         |
      | status | Pending            |
    Then I should see the error "Could not save the task"
    And the new task pop-up should still be open

  Scenario: Keep the task when it cannot be deleted
    Given a task titled "Send report" exists
    And the server cannot be reached
    When I delete the task "Send report"
    And I confirm the deletion
    Then I should see the message "Could not delete the task"
    And the task list should contain a task titled "Send report"
