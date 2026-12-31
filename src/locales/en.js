export default {

  app_login: {
    authorize: 'Authorize',
    consent: 'An application on this computer wants to connect to Kitsu as {full_name}.',
    consent_named: 'An application on this computer, which calls itself "{app_name}", wants to connect to Kitsu as {full_name}.',
    error: 'The application login failed. Please start it again from the application.',
    error_2fa_setup: 'Set up two-factor authentication in Kitsu first, then start the login again from the application.',
    invalid_request: 'This login link is invalid. Please start the login again from the application.',
    title: 'Application login',
    warning: 'Only authorize it if you started this login from the application yourself. It will access Kitsu with your permissions.'
  },

  assets: {
    casted_in_shots: 'Cast in {count} shot | Cast in {count} shots',
    cancel_text: 'Are you sure you want to archive {name}?',
    create: 'Create an asset',
    delete_error: 'An error occurred while deleting this asset. There may be existing data currently linked to it. Are you sure this asset has no task linked to it?',
    delete_for_selection: 'Delete the selected asset | Delete the {nbSelectedAssets} selected assets',
    delete_for_selection_hard_text: 'Are you sure you want to permanently remove the selected assets? All related tasks, comments and previews will also be deleted. Please confirm by typing \'DELETE\' below.',
    delete_for_selection_hard_lock_text: 'DELETE',
    delete_text: 'Are you sure you want to remove {name} from your database?',
    edit_fail: 'Saving failed. An asset with a similar name may already exist.',
    edit_success: 'Asset {name} successfully edited.',
    edit_title: 'Edit asset',
    empty_list: 'There are no assets in the production. How about creating some?',
    empty_list_read_only: 'There are no assets in this production.',
    linked: 'Linked',
    multiple_delete_error: 'An error occurred while deleting an asset. There may be existing data currently linked to it. Are you sure there are no tasks linked to a selected asset?',
    only_current_episode: 'Only current episode',
    new_asset: 'New asset',
    new_assets: 'Create assets',
    new_success: 'Asset {name} successfully created.',
    no_cast_in: 'This asset is not cast in any shot.',
    no_concept: 'No concepts linked to this asset',
    number: 'asset | assets',
    restore_text: 'Are you sure you want to restore {name} from your archive?',
    restore_error: 'An error occurred while restoring this asset.',
    show_linked: 'Display breakdown assets',
    tasks: 'Asset tasks',
    title: 'Assets',
    fields: {
      description: 'Description',
      episode: 'Ep.',
      name: 'Name',
      production: 'Prod',
      ready_for: 'Ready for',
      time_spent: 'Time',
      type: 'Type',
      hidden_from_client: 'Displayed to client',
      shared: 'Shared in asset library',
    }
  },

  asset_types: {
    add_asset_type_placeholder: '+ Add asset type',
    add_asset_type_to_library: 'Add an asset type to the library',
    all_asset_types: 'All asset types',
    all_hidden: 'All asset types are hidden.',
    create: 'Create an asset type',
    create_error: 'An error occurred while saving this asset type. Are you sure there is no asset type with a similar name?',
    delete_text: 'Are you sure you want to remove {name} from your database?',
    delete_error: 'An error occurred while deleting this asset type. There may be existing data currently linked to it. Are you sure this asset type has no asset linked to it?',
    edit_title: 'Edit asset type',
    include_all: 'Includes all asset task types',
    new_asset_type: 'Add an asset type',
    number: 'asset type | asset types',
    production_description: 'Assets of this production can only use the asset types listed here.',
    restore_studio_workflow: 'Use the studio workflow',
    title: 'Asset types',
    workflow_production: 'Production workflow',
    workflow_studio: 'Studio workflow',
    production_title: 'Asset type stats',
    fields: {
      name: 'Name',
      short_name: 'Short name',
      description: 'Description',
      task_types: 'Workflow'
    }
  },

  backgrounds: {
    create_error: 'An error occurred while saving this background. Is this name already used by another background, maybe an archived one?',
    delete_text: 'Are you sure you want to remove {name} from your database?',
    delete_error: 'An error occurred while deleting this background. There may be existing data currently linked to it. Are you sure this background has no task linked to it?',
    file_error: '"{name}" could not be saved. Is it a valid HDRi file?',
    name: 'background',
    number: 'background | backgrounds',
    edit_background: 'Edit background',
    new_background: 'Add a new background',
    no_background: 'The studio has no 3D background yet.',
    production_description: '3D backgrounds offered in the player for the 3D previews of this production.',
    save_error: 'An error occurred while saving this background.',
    title: '3D backgrounds',
    wrong_file_format: '"{name}" is not an HDRi file (.hdr).',
    fields: {
      is_default: 'Is default',
      name: 'Name',
      file: 'HDRi file'
    }
  },

  board: {
    title: 'Board',
    empty: 'Nothing to show on the board: you have no ongoing tasks, your search returned no results, or no task statuses are enabled for your role in the production settings.',
    settings: {
      description: 'Roles that see this status as a column on their board.',
      title: 'Board status',
      visible: 'Displayed on kanban board of...',
      select_all: 'Select all',
      unselect_all: 'Unselect all'
    }
  },

  bots: {
    bots: 'bot | bots',
    confirm_edit: 'Save bot changes',
    copy_token_warning: 'Make sure you copy the token below. You will not be able to see it again.',
    create: 'Create bot',
    departments_empty: 'This bot isn\'t linked to any department.',
    edit_avatar_error: 'An error occurred while updating the bot avatar.',
    edit_title: 'Edit bot',
    new_bot: 'Add a new bot',
    new_token_title: 'New API token for {name}',
    new_token_warning: 'If you generate a new token, the old one will be disabled.',
    no_bot: 'There is no bot. Do you want to create one?',
    generate: 'Generate a new token',
    title: 'Bots',
    token_copied: 'Token copied to clipboard!',
    fields: {
      name: 'Name',
      expiration_date: 'Expiration date',
      token: 'token',
    }
  },

  breakdown: {
    change_label: 'Change the label',
    copy_casting: 'Copy this casting (ctrl + V pastes it on the selected lines)',
    edit_label: 'Change the asset\'s label',
    empty: 'Empty casting',
    label: 'Label',
    link_assets: 'Link assets',
    nb_assets: '{count} asset | {count} assets',
    nb_occurrences: '{count} occurrence | {count} occurrences',
    nb_ready: '{ready} / {total} ready',
    occurrences: 'Occurrences',
    picture_mode: 'Switch to picture mode',
    remove_from_casting: 'Remove from casting',
    save_error: 'Error while saving casting',
    show_library: 'Display library',
    text_mode: 'Switch to text mode',
    title: 'Breakdown',
    undo: 'Undo the last casting change (ctrl + Z)',
    view_as_cards: 'View as cards',
    view_as_list: 'View as list',
    options: {
      fixed: 'fixed',
      animate: 'animate'
    },
    remove: {
      confirm: 'Remove asset from its episode',
      error: 'There was a server error while removing the asset. Please try again. If the problem persists, please contact our support team.',
      text: 'If you remove this asset from the selected episode, it will also be removed from all the underlying shots. Are you sure you want to remove it?'
    },
    fields: {
      standby: 'STDB'
    },
    filters: {
      all: 'All lines',
      asset: 'Filter by cast asset…',
      empty: 'Without casting',
      label: 'Lines',
      standby: 'Standby'
    }
  },

  budget: {
    add_entry: 'Add an entry',
    analytics: 'Budget analytics',
    cash_evolution: 'Expense evolution',
    cash_repartition: 'Expense breakdown',
    clear_exception: "Clear this month's salary override",
    cost: 'Cost',
    costs: 'Real costs',
    departments: 'Departments',
    expenses_error: 'An error occurred while loading the real costs. Please contact our support team.',
    budgets_error: 'An error occurred while loading the budgets. Please contact our support team.',
    budget_entries_error: 'An error occurred while loading the budget entries. Please contact our support team.',
    create_budget: 'Create a new budget',
    create_budget_error: 'An error occurred while saving this budget. Please contact our support team.',
    delete_budget: 'Delete budget',
    delete_budget_entry_error: 'An error occurred while deleting this budget entry. Please contact our support team.',
    delete_budget_entry_message: 'Are you sure you want to delete this budget entry?',
    delete_budget_error: 'An error occurred while deleting this budget. Please contact our support team.',
    delete_budget_message: 'Are you sure you want to delete the budget {name}? Please confirm by typing the budget name below.',
    difference: 'Difference',
    edit_budget: 'Edit current budget version',
    edit_budget_entry: 'Edit entry',
    entries: 'Entries',
    gap: 'Gap',
    months: 'Months',
    new_hiring: 'New hiring',
    new_version: 'New version',
    no_budget_found: 'There is no budget for this production. Do you want to create one?',
    no_budget_entries_found: 'There is no budget entry for this production. Do you want to create one?',
    no_analytics_to_show: 'There is no analytics to show for this production. Create a budget and add entries to see the analytics.',
    remaining: 'Remaining',
    previsional_costs: 'Estimated',
    remaining_and_costs: 'Rem. + Costs',
    salary_scale_title: 'Salary scale',
    show_expenses: 'Show real costs',
    show_items: 'Count hardware and software',
    title: 'Budget',
    fields: {
      base_salary: 'Salary',
      currency: 'Currency',
      daily_salary: 'Daily salary',
      duration: 'Duration',
      department: 'Department',
      months_duration: 'Months duration',
      name: 'Name',
      person: 'Person',
      position: 'Position',
      revision: 'Revision',
      start_date: 'Start date',
      end_date: 'End date',
      monthly_salary: 'Monthly salary',
      total_salary: 'Total salary',
      seniority: 'Seniority'
    },
    positions: {
      artist: 'Artist',
      lead: 'Lead',
      supervisor: 'Supervisor'
    },
    seniorities: {
      junior: 'Junior',
      mid: 'Mid',
      senior: 'Senior'
    }
  },

  burndown: {
    estimations: 'Estimations',
    ideal: 'Ideal',
    projection: 'Projection',
    remaining_days: 'Remaining person days',
    remaining_tasks: 'Remaining tasks',
    title: 'Burndown chart'
  },

  chats: {
    delete_message: 'Are you sure you want to delete this message?',
    delete_message_confirm: 'Delete message',
    join: 'Join chat',
    join_error: 'An error occurred while joining the chat.',
    leave: 'Leave chat',
    leave_error: 'An error occurred while leaving the chat.',
    loading_error: 'An error occurred while loading the chat.',
    no_message_yet: 'No message',
    no_chat: 'You aren\'t currently participating in any entity chats. Search for an entity and join a chat from its page.',
    search_entity: 'Search for entity',
    send: 'Send',
    send_error: 'An error occurred while sending the message.',
    title: 'Entity chats',
  },

  comments: {
    save: 'Save the comment',
    title: 'Comments',
    add_attachment: 'Add attachment',
    add_attachment_to_reply: 'Add attachment to reply',
    add_checklist: 'Add checklist',
    add_comment: 'Leave a comment...',
    add_frame_to_checklist: 'Add current frame',
    add_frame_to_comment: 'Add current frame to comment',
    add_emoji: 'Add an emoji',
    add_link: 'Add a URL link',
    add_preview: 'Add preview revisions to publish',
    attachments: 'Attachments',
    attachments_to_add: 'Add attachments',
    checklist: 'Checklist',
    change_preview: 'Change preview',
    confirm_publish: 'There are no preview files set for publishing. Are you sure you want to publish your comment?',
    confirm_publish_button: 'Post comment without publishing files',
    comment_from_client: 'Comment from client',
    copy_to_new_comment: 'Copy into a new comment',
    formatting: {
      title: 'Formatting',
      bold: 'Bold',
      italic: 'Italic',
      strikethrough: 'Strikethrough',
      code: 'Code',
      quote: 'Quote',
      bulleted_list: 'Bulleted list',
      ordered_list: 'Numbered list',
      source: 'Markdown source'
    },
    for_client_off: 'Text not visible to clients. Click to make text visible to clients',
    frame_order: 'Frame order',
    move_checklist_item: 'Drag to reorder, or press Alt + an arrow key',
    for_client_on: 'Text visible to clients. Click to hide text from clients',
    for_client_badge: 'Text visible to clients',
    toggle_for_client: 'Client visibility',
    draft_off: 'Text visible to the team. Click to keep the text unpublished',
    draft_on: 'Text unpublished, visible to management only. Click to make the text visible to the team',
    unpublished_badge: 'Unpublished',
    publish_comment: 'Publish',
    edit_title: 'Edit comment',
    edited_by: 'Edited by {name}',
    action_error: 'Could not save. Please try again.',
    edit_error: 'An error occurred while editing the comment. Please contact our support team.',
    edit_deleted_error: 'This comment was deleted or moved to another task in the meantime.',
    error: 'An error occurred while posting comment',
    max_retakes_error: 'You cannot add retakes anymore on this task.',
    mention_status_closed: 'You can reply to comments but not post a new one: the status of this task is not enabled for your role.',
    revision_taken_error:
      'Revision {revision} already exists. Choose another number.',
    unknown_status_error:
      'The selected task status is not available anymore. Please reload the page and try again.',
    unsupported_file_error:
      '"{name}" cannot be added: its file format is not supported.',
    unreadable_picture_error: '"{name}" could not be read as a picture.',
    upload_in_progress: 'Upload in progress',
    new_revision: 'New revision',
    no_attachments: 'There are no attachments for this comment.',
    pin: 'Pin',
    pinned: 'Pinned',
    pinned_revision: 'Pinned revision',
    player: {
      play: 'Play',
      pause: 'Pause',
      mute: 'Mute',
      unmute: 'Unmute',
      fullscreen: 'Fullscreen',
      download: 'Download',
      video_unavailable: 'Video unavailable',
      audio_unavailable: 'Audio unavailable',
      image_unavailable: 'Image unavailable'
    },
    post_status: 'Post comment',
    previews: 'Preview files to publish as a new revision',
    retake: 'Retake',
    revision: 'revision',
    selected_files: 'Selected files',
    show_less: 'Show less',
    show_more: 'Show more',
    task_placeholder: 'New item...',
    text: 'Text',
    unpin: 'Unpin',
    validated: 'Validated!',
    move_to_task: 'Move to',
    move_modal: {
      confirm: 'Move the comment',
      title: 'Move comment to another task',
      intro: 'Pick a task of the same entity to move this comment to. Notifications will be sent on the destination task as for a new comment.',
      target_label: 'Destination task',
      no_target: 'No other task is available on this entity.',
      error: 'Could not move the comment. Please contact our support team.'
    },
    fields: {
      text: 'Text',
      created_at: 'Creation date',
      task_status: 'Task status',
      person: 'Person\'s name',
      checklist: 'Checklist',
      acknowledgements: 'Acknowledgements',
      revision: 'Revision',
      attachments: 'Attachments'
    }
  },

  concepts: {
    actions: {
      empty: 'No links',
      remove_link: 'Remove link',
      title: 'Links to concepts'
    },
    add_concept: 'Add files for new concepts',
    add_concept_error: 'An error occurred while adding concepts.',
    add_confirm: 'Add the concepts',
    add_links: 'Add links to assets',
    add_new_concept: 'Add new concepts',
    delete_for_selection: 'Delete the selected concept | Delete the {nbSelectedConcepts} selected concepts',
    delete_for_selection_hard_lock_text: 'DELETE',
    delete_for_selection_hard_text: 'Are you sure you want to permanently remove the selected concepts? All related tasks, comments and previews will also be deleted. Please confirm by typing \'DELETE\' below.',
    drop_new_concepts: 'Drop new concept files here',
    empty: 'There are no concepts for this production',
    fields: {
      asset: 'Asset',
      asset_type: 'Asset type',
      created_at: 'Creation date',
      entity_type: 'Entity type',
      last_comment_date: 'Last comment',
      publisher: 'Published by',
      updated_at: 'Update date'
    },
    folders: {
      create: 'Create a folder',
      delete: 'Delete folder',
      delete_error: 'An error occurred while deleting this folder.',
      delete_text: 'Are you sure you want to delete the folder {name}? Its concepts are kept and go back to the root.',
      edit_error: 'An error occurred while saving this folder. Another folder may already have this name.',
      empty: 'This folder is empty',
      move: 'Move to a folder',
      name: 'Folder name',
      new: 'New folder',
      none: 'No folder',
      rename: 'Rename folder'
    },
    multiple_delete_error: 'An error occurred while deleting a concept. There may be existing data currently linked to it. Are you sure there is no task linked to a selected concept?',
    no_concept_selected: 'No concept selected',
    title: 'Concepts',
    upload_cancelled:
      'File not uploaded, its comment was deleted: | Files not uploaded, their comments were deleted:',
    uploading: 'Uploading concepts'
  },

  custom_actions: {
    create: 'Create a custom action',
    create_error: 'An error occurred while saving this custom action. Are you sure that there is no other action with the same name?',
    delete_text: 'Are you sure you want to remove custom action {name} from your database?',
    delete_error: 'An error occurred while deleting this custom action.',
    edit_title: 'Edit a custom action',
    new_custom_action: 'Add a custom action',
    number: 'custom action | custom actions',
    run_for_selection: 'Run custom action for the selected task | Run custom action for the {nbSelectedTasks} selected tasks',
    title: 'Custom actions',
    fields: {
      name: 'Name',
      url: 'URL',
      entity_type: 'Entity type',
      is_ajax: 'Use AJAX'
    },
    entity_types: {
      all: 'All',
      asset: 'Asset',
      shot: 'Shot',
      sequence: 'Sequence',
      edit: 'Edit',
      episode: 'Episode',
    }
  },

  status_automations: {
    add_condition: '+ Add condition',
    add_status_automation_placeholder: '+ Add status automation',
    change_ready_for: 'changes "ready for" to',
    change_status: 'changes the status of',
    create: 'Create an automation',
    create_error: 'Could not save. Please try again.',
    delete_text: 'Are you sure you want to remove this status automation from your database?',
    delete_blocked_by_productions: 'This automation cannot be deleted while these productions or production templates use it. Open their settings to remove it from them.',
    delete_error: 'An error occurred while deleting this status automation. It may be linked to a production or a production template. If so, you must remove it from every production and template first.',
    edit_title: 'Edit a status automation',
    guard_only_condition_and: 'In this production, {taskType} comes after the applied task type: its status changes do not run this automation, but the condition must still be met.',
    guard_only_condition_or: 'In this production, {taskType} comes after the applied task type: this condition is ignored.',
    number: 'status automation | status automations',
    only_from: 'only from',
    in_title: 'Trigger conditions',
    out_title: 'The change that will be applied on trigger firing',
    new_status_automation: 'Add status automation',
    remove_condition: 'Remove condition',
    remove_condition_on: 'Remove the condition on {taskType}',
    production_description: 'An automation changes a task status, or the next task, when a status is set.',
    productions_title: 'Where this automation is used',
    run_for_selection: 'Run status automation for selected tasks:',
    save_refused: 'This automation cannot be saved as it is.',
    title: 'Automations',
    to_status: 'to',
    trigger_when: 'Trigger when',
    wrong_automation: 'In this production, every condition uses a task type that comes after the applied task type. Their status changes do not run this automation, to avoid infinite cycles: it has no effect.',
    connectors: {
      and: 'and',
      or: 'or'
    },
    errors: {
      max_conditions: 'An automation accepts at most 10 conditions.',
      missing_value: 'Choose a task type and at least one status.',
      output_in_conditions: 'The applied task type cannot be used in the conditions.',
      same_task_type: 'This task type is already used by another condition: add the statuses there.'
    },
    fields: {
      conditions: 'Conditions',
      entity_type: 'Entity type',
      in_task_type: 'Task type',
      in_task_status: 'Task status',
      out_field_type: 'Applied change',
      out_task_type: 'Applied task type',
      out_task_status: 'Applied task status',
      import_last_revision: 'Import last revision',
      operator: 'Operator',
      out_only_if_task_status_ids: 'Only when the applied task is in'
    },
    entity_types: {
      asset: 'Asset',
      shot: 'Shot',
      sequence: 'Sequence',
      episode: 'Episode',
      edit: 'Edit'
    },
    field_types: {
      status: 'Status',
      ready_for: 'Ready for'
    },
    help: {
      and: 'Runs when a status change makes all the conditions true. A task type the entity does not have is ignored.',
      import_and: 'The revision comes from the task of the first condition the entity has.',
      import_or: 'The revision comes from the task whose status change met the conditions.',
      new_comments_only: 'Automations run when a new comment changes a status, never when a comment is edited or deleted.',
      or: 'Runs when a status change makes one of the conditions true and none was true before.',
      out_only_if: 'Leave empty to apply the change whatever the status of the applied task.'
    },
    operators: {
      and: 'all of the following conditions are met',
      or: 'any of the following conditions is met'
    }
  },

  departments: {
    all_departments: 'All departments',
    available_items: 'Available items',
    create: 'Create a department',
    create_error: 'An error occurred while saving this department. Are you sure there is no department with a similar name?',
    delete_text: 'Are you sure you want to remove {name} from your database?',
    delete_error: 'An error occurred while deleting this department.',
    edit_title: 'Edit department',
    hardware_used_by_artists: 'Hardware used by artists',
    linked_hardware: 'Linked hardware',
    linked_items: 'Linked items',
    linked_software: 'Linked software',
    no_items_linked: 'No items linked to this department.',
    no_department: 'No department',
    new_departments: 'Add a department',
    number: 'department | departments',
    select_department: 'Select a department to link items.',
    software_used_by_artists: 'Software used by artists',
    title: 'Departments',
    fields: {
      name: 'Name',
      color: 'Color'
    }
  },

  closures: {
    add: 'Add a closure',
    add_on_day: 'Add a closure on {date}',
    closed_day: 'Closure day: {description}',
    default_description: 'Closure day',
    delete: 'Delete closure',
    delete_error: 'An error occurred while deleting this closure.',
    delete_text: 'Are you sure you want to remove {name} from your database?',
    description_placeholder: 'Christmas, summer closure…',
    edit_error: 'An error occurred while saving this closure.',
    edit_title: 'Edit closure',
    empty_past: 'No past closure.',
    empty_upcoming: 'No upcoming closure.',
    explanation: 'The days of a closure are days off for the whole studio: the schedules gray them out and skip them when they plan a task from its estimate, and the timesheets expect no hours on them.',
    nb_closures: '{count} closure | {count} closures',
    nb_days_detail: '{nbDays} ({count} working day) | {nbDays} ({count} working days)',
    nb_working_days: '{count} working day | {count} working days',
    past: 'Past',
    title: 'Closure Days',
    too_long: 'A closure lasts {count} day at most. | A closure lasts {count} days at most.',
    upcoming: 'Upcoming',
    fields: {
      dates: 'Dates',
      nb_days: 'Days'
    }
  },

  studios: {
    all_studios: 'All studios',
    create: 'Create a studio',
    create_error: 'An error occurred while saving this studio. Are you sure there is no studio with a similar name?',
    delete_text: 'Are you sure you want to remove {name} from your database?',
    delete_error: 'An error occurred while deleting this studio.',
    edit_title: 'Edit studio',
    new_studios: 'Add a studio',
    no_studio: 'No studio',
    number: 'studio | studios',
    title: 'Studios',
    fields: {
      name: 'Name',
      color: 'Color'
    }
  },

  project_templates: {
    create: 'Create a production template',
    title: 'Templates',
    new_project_template: 'Add a production template',
    edit_title: 'Edit production template',
    edit_template: 'Edit template',
    nb_templates: '{count} template | {count} templates',
    create_error: 'An error occurred while saving this template. Are you sure there is no template with a similar name?',
    delete_text: 'Are you sure you want to remove {name} from your database?',
    delete_error: 'An error occurred while deleting this template.',
    number: 'production template | production templates',
    select: 'Select a template',
    apply: 'Apply template',
    empty: 'No production template yet. Create one to quickly configure new productions.',
    name_required: 'A name is required.',
    duplicate_name: 'A production template with this name already exists.',
    ratio_error: 'Ratio must follow the x:y format (e.g. 16:9).',
    resolution_error: 'Resolution must follow the WxH format (e.g. 1920x1080).',
    add_metadata: 'Add metadata column',
    backgrounds_explanation: '3D backgrounds offered in the player for the 3D previews of the productions created from this template.',
    clients: {
      access_description: 'These settings choose what clients see in the productions created from this template, preview account included.',
      access_stats_description: 'Clients can open the statistics pages of the production.',
      statuses_empty: 'This template has no task status.',
      statuses_overridden: 'Set for this template'
    },
    metadata_explanation: 'Metadata columns added to the productions created from this template.',
    fields: {
      name: 'Name',
      description: 'Description',
      entity_type: 'Entity type'
    },
    settings_menu: {
      template: 'Template'
    },
    tabs: {
      task_types: 'Task types',
      task_statuses: 'Task statuses',
      asset_types: 'Asset types',
      status_automations: 'Status automations',
      metadata_descriptors: 'Metadata'
    }
  },

  entities: {
    build_filter: {
      add_descriptor_filter: 'Add a metadata filter',
      add_status_filter: 'Add a task status filter',
      add_value: 'Add a value',
      all_types: 'All asset types',
      apply: 'Apply the filter',
      asset_type: 'Asset type',
      assets_ready: 'Ready',
      assets_not_ready: 'Not ready',
      assignation: 'Assignment',
      assignation_exists_for: 'Assignments exist for',
      assigned_to: 'Assigned to',
      checked: 'Checked',
      descriptor: 'Metadata',
      equal: 'Equal',
      in: 'In',
      is_assets_ready: 'Assets are ready',
      no_assignation_for: 'No assignment exists for',
      no_filter: 'No filter',
      not_assigned_to: 'Not assigned to',
      not_checked: 'Not checked',
      not_equal: 'Not equal',
      not_in: 'Not in',
      status: 'Task status',
      thumbnail: 'Thumbnail presence',
      title: 'Filter on...',
      union_and: 'Match all the following filters',
      union_or: 'Match one of the following filters',
      with_task: 'With a task',
      with_thumbnail: 'With thumbnail',
      without_task: 'Without a task',
      without_thumbnail: 'Without thumbnail'
    },

    deleted_count: '{count} deleted | {count} deleted',

    display_options: 'Display settings',

    logs: {
      no_logs: 'There are no time logs for this entity.'
    },


    output_files: {
      extension: 'Extension',
      name: 'Name',
      no_output_files: 'There are no output files for this entity.',
      person: 'Owner',
      revision: 'Revision',
      size: 'Size',
      status: 'Status',
      task_type: 'Task type',
      type: 'Type',
    },

    preview_files: {
      extension: 'Extension',
      no_preview_files: 'There are no preview files for this entity.',
      original_file_name: 'Original file name',
      position: 'Position',
      revision: 'Revision',
      size: 'Size',
      status: 'Status',
      task_type: 'Task type',
      uploaded_at: 'Uploaded at',
      uploader: 'Uploaded by'
    },

    title: 'Entities',

    thumbnails: {
      assets_pattern: '"AssetType AssetName" e.g. Environment_Forest.',
      confirm: 'Add the thumbnails',
      edits_pattern: '"EditName" e.g. Trailer.',
      edits_tvshow_pattern: '"EpisodeName EditName" e.g. E01_Trailer.',
      error: 'An error occurred while uploading thumbnails',
      explanation: 'Adding a thumbnail requires setting a new preview. To set several thumbnails at the same time, you must first choose a task type to create the new previews. The thumbnails will be set from these new previews.',
      explanation_two: 'Then, you need to select the files you want to upload. To find the right entities, the file names must match the following pattern:',
      invalid_files: 'Invalid files (not matching pattern)',
      select_files: 'Select files',
      selected_files: 'Selected files',
      select_task_type: 'Select task type',
      shots_pattern: '"SequenceName ShotName" e.g. SQ01_SH01.',
      shots_tvshow_pattern:
        '"EpisodeName SequenceName ShotName" e.g. E01_SQ01_SH01.',
      title: 'Add thumbnails',
      undefined: 'Undefined',
      undefined_pattern: 'Undefined',
      upload: 'Add thumbnails'
    },

    working_files: {
      no_working_files: 'There are no working files for this entity.'
    }
  },

  estimation: {
    title: 'Estimation'
  },

  episodes: {
    all_episodes: 'All',
    all_hidden: 'All episodes are hidden.',
    create: 'Create an episode',
    edit_error: 'An error occurred while saving this episode. Are you sure there is no episode with a similar name?',
    delete_error: 'An error occurred while deleting this episode. There may be existing data currently linked to it. Are you sure this episode has no sequence linked to it?',
    delete_text: 'Are you sure you want to remove {name} from your database? All related shots and previews will also be deleted. Please confirm by typing the episode name below.',
    edit_title: 'Edit episode',
    empty_list: 'There are no episodes in the production. How about creating some?',
    empty_list_read_only: 'There are no episodes in this production.',
    new_episode: 'New episode',
    new_episodes: 'Create episodes',
    no_casting: 'The episode casting is empty.',
    number: 'episode | episodes',
    restore_error: 'An error occurred while restoring this episode.',
    tasks: 'Episode tasks',
    title: 'Episodes',
    stats_title: 'Episode stats',
    fields: {
      name: 'Name',
      description: 'Description',
      time_spent: 'Time',
      placeholder: 'E01'
    },
    status: {
      'canceled': 'Canceled',
      'complete': 'Complete',
      'standby': 'Standby',
      'running': 'Running'
    }
  },

  hard_delete: {
    delete_for_selection_hard_text: 'Are you sure you want to permanently remove the selected items? Please confirm by typing \'DELETE\' below.',
    delete_for_selection_hard_lock_text: 'DELETE',
  },

  hardware_items: {
    create: 'Create a hardware item',
    create_error: 'An error occurred while saving the hardware item.',
    delete_error: 'An error occurred while deleting the hardware item.',
    delete_text: 'Are you sure you want to delete this hardware item?',
    edit_title: 'Edit hardware item',
    new_hardware_item: 'New hardware item',
    number: 'hardware item | hardware items',
    title: 'Hardware items',

    fields: {
      inventory_amount: 'Inventory amount',
      monthly_cost: 'Monthly cost',
      name: 'Name',
      remaining_amount: 'Remaining amount',
      short_name: 'Short name'
    }
  },

  keyboard: {
    altdown: 'Move task selection down',
    altj: 'Select the previous preview',
    altk: 'Select the next preview',
    altleft: 'Move task selection left',
    altright: 'Move task selection right',
    altup: 'Move task selection up',
    object_viewer: 'Object viewer',
    rotate_hdr: 'Rotate environment map',
    change_fov: 'Change focal length',
    annotations: 'Annotations',
    ctrldown: 'Move metadata cell selection down',
    ctrlleft: 'Move metadata cell selection left',
    ctrlright: 'Move metadata cell selection right',
    ctrlup: 'Move metadata cell selection up',
    draw: 'Set draw mode on',
    erase: 'Set eraser mode on',
    plhome: 'Go to the first frame',
    plend: 'Go to the last frame',
    plaltleft: 'Go to the last frame of the previous shot',
    plalto: 'Switch between 0% and 100% opacity in comparison mode',
    plaltright: 'Go to the first frame of the next shot',
    navigation: 'Navigation',
    redo: 'Redo',
    undo: 'Undo',
    playlist_navigation: 'Playlist navigation',
    remove_annotation: 'Remove annotation',
    shortcuts: 'Shortcuts',
    player: 'Player',
    play_pause: 'Play / pause',
    play_pause_typing: 'Play / pause (even while typing a comment)',
    previous_frame: 'Previous frame',
    next_frame: 'Next frame',
    previous_annotation: 'Previous annotation',
    next_annotation: 'Next annotation',
    copy_annotation: 'Copy selected annotation',
    paste_annotation: 'Paste annotation',
    pan_image: 'Pan the image',
    zoom_image: 'Zoom the image',
    straight_line: 'Draw a straight line',
    constant_width: 'Draw at a constant width (no pressure)',
    move_entity_left: 'Move selected entity to the left',
    move_entity_right: 'Move selected entity to the right',
    scrub_anywhere: 'Scrub the timeline from anywhere in the player',
    move_annotation_marker:
      'On a timeline marker: move your drawings to another frame',
    hold_annotation_marker:
      'On a timeline marker: keep your drawings visible on the next frames',
    focus_comment: 'Toggle focus between the player and the comment box',
    first_frame: 'Go to the first frame',
    last_frame: 'Go to the last frame'
  },

  intro: {
    join_discord: 'Join the community Discord',
    join_partner: 'Join our partner program',
    main: 'To make our project thrive, we need your support. Here are some simple ways you can help:',
    star_github: 'Star our repository on GitHub',
    title: 'How to support Kitsu'
  },

  login: {
    back_to_login: 'Go back to login page',
    choose_totp: 'Enter two-factor authentication code via TOTP',
    choose_fido: 'Use a FIDO device',
    choose_email_otp: 'Enter two-factor authentication code via email',
    choose_recovery_code: 'Use a recovery code',
    error_requesting_fido: 'An error occurred while requesting FIDO challenge.',
    error_sending_email: 'An error occurred while sending OTP via email.',
    first_connection: 'To log in for the first time, you need to set up a password. To do this, you must run the password reset procedure.',
    first_connection_2: 'Please provide the email used for your Kitsu account and we will send you the reset password link.',
    first_connection_title: 'Welcome to Kitsu!',
    forgot_password: 'Forgot password?',
    information_totp: 'Open the two-factor authenticator (TOTP) app on your mobile device to view your authentication code.',
    information_fido: 'Plug your FIDO device into your computer.',
    information_email_otp: 'Check your email to view your authentication code.',
    information_recovery_code: 'If you are unable to use any other two-factor authentication, enter one of your recovery codes to verify your identity.',
    login: 'Log in',
    login_failed: 'Login failed, please verify your credentials.',
    login_inactive: 'Login failed, your account is inactive.',
    login_network_failed: 'Could not reach the server. Check your connection.',
    login_server_failed: 'The server is unavailable. Please contact your administrator.',
    login_page: 'Cancel',
    new_link_sent_to: 'A new link was sent to:',
    new_link_use_most_recent: 'Please use the most recent email.',
    redirecting: 'Redirecting in {count} second... | Redirecting in {count} seconds...',
    reset_change_password: 'Change password',
    reset_change_password_failed: 'Changing password failed. Please restart the procedure.',
    reset_change_password_form_failed: 'There is a problem with the password you provided. Please verify that it is at least 8 characters long and that both passwords match.',
    reset_change_password_token_failed: 'This link has expired or has already been used.',
    reset_change_password_succeed: 'Your password was changed successfully. Please return to the login page to use it.',
    reset_change_password_title: 'Enter a new password',
    reset_password: 'Reset password',
    reset_password_failed: 'Resetting your password failed. Please verify your email.',
    reset_password_succeed: 'Resetting your password succeeded. Please check your inbox.',
    reset_password_title: 'Enter your email to reset your password',
    retry_fido_challenge: 'Retry FIDO challenge',
    send_email_otp: 'Resend OTP by email',
    send_new_link: 'Send me a new link',
    send_new_link_failed: 'Could not send a new link. Please try again.',
    set_password_title: 'Welcome to Kitsu!',
    set_password: 'Set your password',
    title: 'Log in to Kitsu',
    too_many_failed_login_attemps: 'Too many failed login attempts, please wait a few minutes.',
    unable_to_verify_email_otp: 'Unable to verify with email?',
    unable_to_verify_recovery_code: 'Don\'t have a recovery code?',
    unable_to_verify_totp: 'Unable to verify with TOTP?',
    unable_to_verify_fido: 'Don\'t have your FIDO device?',
    verify: 'Verify',
    wrong_totp: 'TOTP verification failed.',
    wrong_email_otp: 'OTP via email verification failed. Only the code from the most recent email works, for 5 minutes after it was sent.',
    wrong_recovery_code: 'Recovery code verification failed.',
    wrong_fido_challenge: 'FIDO challenge verification failed.',
    fields: {
      email: 'Email',
      password: 'Password',
      password2: 'Password again',
      totp: 'TOTP',
      email_otp: 'OTP via email',
      recovery_code: 'Recovery code'
    },
    login_with_saml: 'SSO login with {saml_idp_name}',
    saml: 'SSO login',
    login_with_oidc: 'SSO login with {oidc_idp_name}',
    oidc: 'SSO login',
  },

  logs: {
    action_label: 'Action',
    action_placeholder: 'All actions',
    date_range_label: 'Date range',
    date_range_placeholder: 'All dates',
    empty_list: 'There are no logs for the selected date.',
    nb_events: '{count} event listed | {count} events listed',
    object_label: 'Object',
    object_placeholder: 'All objects',
    only_files: 'Only file events',
    people_label: 'Users',
    people_placeholder: 'All users',
    title: 'Logs',
    audit: {
      title: 'Activity logs'
    },
    logins: {
      ip_address: 'IP address',
      origin: 'Origin',
      title: 'Login logs',
      user: 'User'
    },
    preview_files: {
      date: 'Creation date',
      empty_list: 'There are no broken or ongoing previews.',
      entity_name: 'Entity name',
      explanation: 'This page lists all preview files in an intermediary state: processing or broken. It shows how many preview files are processing or which files failed to complete.',
      file_name: 'File name',
      mark_broken: 'Mark as broken',
      person: 'User',
      production: 'Production',
      revision: 'Revision',
      status: 'Status',
      statuses: {
        broken: 'Server processing failed',
        missing: 'File upload failed',
        processing: 'Server processing in progress'
      },
      task_type_id: 'Task type',
      title: 'Preview files'
    }
  },

  main: {
    about: 'About',
    active: 'Active',
    add: 'Add',
    after: 'After',
    admin: 'Admin',
    all: 'All',
    all_assets: 'All assets',
    all_edits: 'All edits',
    all_episodes: 'All episodes',
    all_shots: 'All shots',
    apply: 'Apply',
    archived: 'Archived',
    attach_snapshots: 'Attach snapshots from your annotation',
    attach_snapshots_with_label: 'Attach snapshots with a label burned in',
    avatar: {
      open_page: 'Open {personName} page',
      unassign: 'Unassign {personName}'
    },
    back: 'Back',
    before: 'Before',
    cancel: 'Cancel',
    cell_save_error:
      '"{name}" could not be saved: the previous value is back. Please reload the page and try again.',
    cells_save_error:
      'Some changes could not be saved: the previous values are back. Please reload the page and try again.',
    changelog: 'Changelog',
    clear_filters: 'Clear current filters',
    clear_selection: 'Clear current selection',
    clear_sorting: 'Clear current sorting',
    click_to_add: 'Click to add',
    click_to_remove: 'Click to remove',
    close: 'Close',
    color: 'Color',
    copy: 'Copy',
    collapse: 'Collapse',
    collapse_all: 'Collapse all',
    column_options: 'Column options',
    column_visibility: 'Visible columns',
    continue: 'Continue',
    create_and_add_another: 'Create and add another',
    create_and_stay: 'Create and stay',
    created_by: 'Created by',
    date: 'Date',
    date_range: '{start} → {end}',
    dark_theme: 'Dark theme',
    day: 'Day',
    days: 'day | days',
    days_spent: 'day spent | days spent',
    days_estimated: 'day estimated | days estimated',
    days_expected: 'day expected | days expected',
    filter_group_create: 'Create a filter group',
    hours_spent: 'hour spent | hours spent',
    hours_estimated: 'hour estimated | hours estimated',
    hours_expected: 'hour expected | hours expected',
    delete: 'Delete',
    delete_all: 'Delete all',
    delete_text: 'Are you sure you want to remove {name} from your database?',
    department: 'Department',
    description: 'Description',
    developer_documentation: 'Developer documentation',
    disable_desktop_notifications: 'Disable desktop notifications',
    documentation: 'Documentation',
    download: 'Download',
    drop_files_here: 'Drop files here',
    edit: 'Edit',
    edit_deleted_error: '"{name}" could not be saved: it was deleted in the meantime.',
    edit_mode_on: 'Toggle edit mode',
    empty_comment: 'Empty comment',
    empty_list: 'This list is empty',
    empty_schedule: 'There are no tasks or they don\'t have start dates.',
    enable_desktop_notifications: 'Enable desktop notifications',
    end_date: 'End date',
    entities: 'Entities',
    estimation: 'Estimation',
    estimation_short: 'Est.',
    expand: 'Expand',
    expand_all: 'Expand all',
    export: 'Export',
    feedback: 'Roadmap / feedback',
    files_selected: '{count} file selected | {count} files selected',
    filter_group: 'Filter group',
    filter_group_add: 'Add a filter group',
    filter_group_edit: 'Edit a filter group',
    filter_group_empty: 'No filter',
    filter_group_error: 'An error occurred while saving this filter group.',
    filter_name_taken: 'This name is already used in this list.',
    for: 'For',
    fps: 'FPS',
    frames: 'Frames',
    frame_in: 'Frame in',
    frame_out: 'Frame out',
    from: 'From',
    go_productions: 'Return to production',
    grouped_by: 'Grouped by',
    hour: 'Hour',
    hours: 'hour | hours',
    hide_support_chat: 'Hide support chat',
    history: 'history',
    home: 'Return to the home page',
    import: 'Import',
    import_export: 'Import / export',
    is_shared: 'Shared with the whole team',
    label:{
      casting: 'Casting',
      chat: 'Chat',
      concepts: 'Concepts',
      metadata: 'Metadata',
      output_files: 'Output files',
      preview: 'Preview',
      preview_files: 'Preview files',
      schedule: 'Schedule',
      timelog: 'Timelog',
      working_files: 'Working files'
    },
    less_filters: 'Fewer filters',
    link: 'Link',
    list: 'List',
    load_more: 'Load more',
    loading: 'Loading...',
    loading_data: 'Loading data',
    loading_error: 'An error occurred while loading data.',
    logout: 'Log out',
    modify: 'Modify',
    minimize: 'Minimize',
    main_pack: 'Main pack',
    maximize: 'Maximize',
    man_days: 'person day | person days',
    month: 'Month',
    more_filters: 'More filters',
    move_action_bar: 'Move action bar',
    nb_drawings: 'drawing | drawings',
    nb_frames: 'frame | frames',
    next: 'Next',
    next_entity: 'Next entity',
    no: 'No',
    no_estimation: 'No estimation',
    no_results: 'No results',
    no_results_hint: 'Try another search or widen the filters.',
    none: 'None',
    on: 'On',
    optional: 'optional',
    or: 'or',
    person: 'Person',
    people: 'People',
    preview_3d_not_supported:
      '3D previews are not supported in this browser (WebGL2 is required). Please update it to its latest version.',
    preview_account_banner: 'Preview account (read-only)',
    previous: 'Previous',
    previous_entity: 'Previous entity',
    profile: 'Profile',
    production: 'Production',
    productivity: 'Productivity',
    record_audio: 'Record audio',
    record_video: 'Record video',
    recording: {
      webcam: 'Webcam',
      screen: 'Screen',
      microphone: 'Microphone',
      start: 'Start',
      stop: 'Stop',
      cancel: 'Cancel',
      recording: 'Recording',
      permission_denied: 'Permission denied. Allow microphone/camera access and try again.',
      no_device: 'No microphone or camera found.',
      not_supported: 'Recording is not supported in this browser.'
    },
    remove: 'Remove',
    remove_search_filter_group_button: 'Remove the group',
    remove_search_query: 'Are you sure you want to remove the search query "{name}"?',
    remove_search_query_button: 'Remove the filter',
    remove_search_query_error: 'An error occurred while removing this search query.',
    remove_search_filter_group: 'Are you sure you want to remove the search filter group "{name}"?',
    remove_search_filter_group_error: 'An error occurred while removing this search filter group.',
    reload: 'Reload',
    remaining: 'Remaining',
    reply: 'Reply',
    save_changes: 'Save changes',
    save_picture: 'Save the picture',
    search_query_create: 'Create a search filter',
    select_section: 'Select a section',
    shared_by: 'Shared by {name}',
    save: 'Save',
    search_example: 'ex: {example}',
    search_query: 'Search query',
    search_query_add: 'Add search filter',
    search_query_add_error: 'An error occurred while saving the search filter.',
    search_query_edit: 'Edit search filter',
    search_query_edit_error: 'An error occurred while updating the search filter.',
    search_query_group_deleted_error: 'The filter group was deleted in the meantime. If you save again, the search filter will have no group unless you pick another one.',
    search_query_move_hint: 'Drag to reorder, or press Shift and an arrow key',
    search_query_moved: '{name} moved to position {position} of {count}',
    search_query_too_long: 'This search query is too long. The limit is {count} character. | This search query is too long. The limit is {count} characters.',
    select_column: 'Select column',
    select_file: 'Select files from your hard drive',
    show: 'Show',
    show_support_chat: 'Show support chat',
    skip_to_content: 'Skip to content',
    sorted_by: 'Sorted by',
    sort_by: 'Sort by',
    start_date: 'Start date',
    stick: 'Stick',
    studio: 'Studio',
    status: 'Status',
    tasks: 'Tasks',
    technical_details: 'Technical details:',
    total: 'Total',
    to: 'To',
    timeSpent: 'Time spent',
    tutorials: 'Tutorials',
    type: 'Type',
    unassigned: 'Unassigned',
    unknown: 'Unknown',
    unstick: 'Unstick',
    user: 'User',
    view_preview: 'View preview',
    week: 'Week',
    white_theme: 'Light theme',
    workspace: 'Workspace',
    year: 'Year',
    yes: 'Yes',
    search: {
      clear: 'Clear the search',
      type: 'Type at least 3 characters to perform the search',
      no_result: 'There are no results for this search',
      no_filter: 'Select at least one filter to perform the search'
    },
    annotations: {
      download_pdf: 'Download annotations as PDF',
      download_zip: 'Download annotations as ZIP'
    },
    csv: {
      choose: 'Choose',
      column_type: 'Type of the column {name}',
      create_column_error: 'The column {name} could not be created, so nothing was imported.',
      duplicate_column: 'An earlier column of the file has the same name.',
      duplicate_entries: '{count} entry appears on several lines. Check these lines: some of their values may be lost. | {count} entries appear on several lines. Check these lines: some of their values may be lost.',
      duplicate_entry_lines: '{name}: lines {lines}',
      empty_column: 'empty',
      error_empty: 'The file is empty.',
      error_imported_rows: '{count} row was imported before the error. | {count} rows were imported before the error.',
      import_data: 'Import the data',
      import_success: '{count} row was imported. | {count} rows were imported.',
      error_line: 'Line {line}',
      error_read: 'Could not read the file. Please select it again.',
      error_timeout: 'The import is taking longer than expected and continues in the background.',
      error_timeout_hint: 'Reload the page in a few minutes to check the result before importing again.',
      error_upload: 'An error occurred while uploading your CSV.',
      export_current_view: 'Export current view',
      export_file: 'Export data to CSV',
      import_file: 'Import data from CSV',
      import_title: 'Import data from CSV',
      legend: 'Legend',
      legend_ok: 'Column that will be imported',
      legend_create: 'Column that will be created',
      legend_line_ok: 'Line that will be created',
      legend_ignored: 'Column that was not matched and will not be imported',
      legend_missing: 'Expected column that was not found',
      legend_missing_optional: 'Optional column that was not found',
      legend_disabled: 'Line that will not be updated or created',
      legend_overwrite: 'Line that will be updated',
      legend_incomplete: 'Line missing a required value',
      long_column_name: 'Column names are limited to 120 characters.',
      missing_columns: 'A required column is missing ({columns}). Choose it in the menu of a file column, or add it to the file and upload the file again. | Required columns are missing ({columns}). Choose them in the menus of the file columns, or add them to the file and upload the file again.',
      missing_values: 'Line {lines} has no value in a required column ({columns}). Fill it in or remove it, then upload the file again. | Lines {lines} have no value in a required column ({columns}). Fill them in or remove them, then upload the file again.',
      new_entities_confirmation: 'I confirm that I want to create this new entry | I confirm that I want to create these {count} new entries',
      new_entities_to_create: '{count} line does not match any existing entry and will be created as a new entry: | {count} lines do not match any existing entries and will be created as new entries:',
      new_columns: '{count} column of the file is not in the production | {count} columns of the file are not in the production',
      new_columns_filter: 'Filter by name…',
      new_columns_help: 'Select the columns to create as metadata columns: their values are imported with the file.',
      paste: 'Paste',
      paste_code: 'Please paste your CSV data here:',
      preview: 'Preview',
      preview_episode_name: 'Episode name',
      preview_title: 'Preview of your imported data',
      preview_description: 'Upload a .csv file to populate your entity table.',
      preview_required: 'Headers are used to match columns with the data to be set. They must be included as the first row.',
      preview_edit_paste: 'Edit the pasted data',
      preview_reupload: 'Reupload .csv file',
      required_fields: 'Your CSV requires the following columns:',
      optional_fields: 'Descriptive columns (optional):',
      generic_fields: 'Metadata and task columns (optional):',
      select_file: 'Please select a file from one of your folders:',
      tab_select_file: 'Upload a CSV file',
      tab_paste_code: 'Paste CSV data',
      unknown: 'Unknown column',
      upload_file: 'Browse local files',
      options: {
        title: 'Options',
        update: 'Update existing data'
      }
    },
    edl: {
      import_file: 'Import EDL',
      import_title: 'Import frames / in / out from edit decision list',
      explanation: 'It\'s possible to import common OpenTimelineIO supported files (otio, fcp_xml, fcpx_xml, edl). Shots will be created or updated with the given frame range, frame in, and frame out. Frame in starts at 0.',
      select_file: 'Please select a file from one of your folders:',
      upload_file: 'Browse local files',
      error_upload: 'An error occurred while uploading your EDL.',
      upload_edl: 'Upload EDL',
      naming_convention: 'Naming convention',
      match_case: 'Match case'
    }
  },

  menu: {
    assign_tasks: 'Assign tasks',
    change_priority: 'Change priority',
    change_status: 'Change status',
    copy_client_comments: 'Copy the last client comment',
    create_tasks: 'Create tasks',
    delete_assets: 'Delete assets',
    delete_concepts: 'Delete concepts',
    delete_edits: 'Delete edits',
    delete_shots: 'Delete shots',
    delete_tasks: 'Delete tasks',
    edit_concepts: 'Edit concept links',
    generate_playlist: 'Generate a playlist',
    more_actions: 'More actions',
    run_custom_action: 'Run custom action',
    set_thumbnails: 'Set thumbnails from last preview',
    subscribe: 'Subscribe to notifications'
  },

  my_checks : {
    build_playlist_loaded_only:
      'Only the tasks loaded in the list are included in the playlist',
    title: 'Task to check | Tasks to check'
  },

  news: {
    all: 'All',
    commented_on: 'commented on',
    infos: 'Info',
    only_comments: 'Only comments',
    only_previews: 'Only previews',
    hide_stats: 'Hide stats',
    news: 'news',
    no_news: 'There is no news.',
    no_news_hint: 'Try widening the filters or come back later.',
    show_stats: 'Show stats',
    task_status: 'Task status',
    task_type: 'Task type',
    title: 'News feed'
  },

  not_found: {
    text: 'The link you clicked on is broken or the target was not found. Please return to the home page.',
    title: 'Page not found...'
  },

  notifications: {
    and_change_status: ' and changed the task status',
    all_statuses: 'Read and unread',
    all_types: 'All types',
    all_notifications: 'All notifications',
    assignation: 'Assignment',
    assigned_you: 'assigned you to this task',
    comment: 'Comment',
    commented_on: 'commented',
    desktop: {
      assignation_title: '{name} assigned you',
      banner_blocked_text: 'Desktop notifications are blocked. Allow them in your browser\'s site settings to turn them on.',
      banner_dismiss: 'Not now',
      banner_enable: 'Enable',
      banner_text: 'Get a desktop notification for each new event.',
      comment_title: '{name} commented',
      mention_title: '{name} mentioned you',
      playlist_ready_title: 'Playlist {name} is ready',
      publish_title: '{name} published a preview',
      reply_title: '{name} replied',
      test_notification_title: 'Kitsu notifications enabled',
      test_notification_body: 'You will now receive notifications like this for new events.'
    },
    initial_comment: 'Initial comment',
    mark_all_as_read: 'Mark all as read',
    mention: 'Mention',
    mention_you_on: 'mentioned you in a comment',
    no_notifications: 'There are no notifications for your current productions.',
    only_assignations: 'Only assignments',
    only_comments: 'Only comments',
    only_mentions: 'Only mentions',
    only_non_watching: 'Only non-watching',
    only_playlists_ready: 'Only ready playlists',
    only_read: 'Only read',
    only_replies: 'Only replies',
    only_unread: 'Only unread',
    only_watching: 'Only watching',
    read: 'read',
    to_status: 'to',
    reply: 'Reply',
    replied_on: 'replied to a comment',
    playlist_is_ready: 'Playlist is ready',
    playlist_ready_text: 'A new playlist is ready for review:',
    publish: 'Publish',
    published: 'published a preview',
    show_comments: 'Show comments',
    unread_notifications: 'unread notification | unread notifications',
    title: 'Notifications',
    watching: 'watching'
  },

  onboarding: {
    close: 'Hide the checklist',
    complete: 'You are all set. You can close this checklist.',
    mark_done: 'Mark as done',
    mark_pending: 'Mark as not done',
    open: 'Show the checklist to get started (steps done: {count}/{total})',
    progress: 'Steps done: {count}/{total}',
    read_guide: 'Read the guide',
    step_done: 'Done:',
    step_pending: 'To do:',
    steps: {
      production: 'Create a new production',
      profile: 'Add a profile picture',
      shot: 'Create your first shot',
      task_assignment: 'Assign your first task',
      team_member: 'Invite your first team member'
    },
    title: 'Get started with Kitsu'
  },

  people: {
    active: 'Active',
    add_member_to_team: 'Add a member to the team',
    archive_guest_button: 'Archive the guest',
    confirm_edit: 'Save user changes',
    create: 'Create user',
    create_invite: 'Create user and send invitation',
    create_error: 'A server error occurred while creating or updating this user. Please contact our support team for more information.',
    delete_error: 'An error occurred while deleting this user. There may be existing data currently linked to them. Are you sure this user has no assignments and has written no comments?',
    delete_text: 'Are you sure you want to remove {personName} from your database? All related comments and previews will also be deleted. Please confirm by typing the full user name below.',
    departments_empty: 'This user isn\'t linked to any department.',
    edit_avatar_error: 'An error occurred while updating the user\'s avatar.',
    edit_title: 'Edit user',
    empty_team: 'There is no one listed in the production team.',
    global_role: 'Global role: {role}',
    import_from_production: 'Import a team from another production',
    import_from_department: 'Import an entire department',
    import_from_unlisted: 'Add from unlisted people',
    invite: 'Send an invitation',
    invite_error: 'An error occurred while sending the invitation',
    invite_success: 'Invitation was successfully sent',
    copy_invite_link: 'Copy invitation link',
    invite_link_copied: 'Invitation link copied to clipboard!',
    invite_link_error: 'An error occurred while generating the invitation link',
    invite_link_refused: 'This user\'s password is protected. Send the invitation by email instead.',
    new_person: 'Add a new user',
    no_task_assigned: 'There are no running tasks assigned to you',
    no_task_done: 'You have no validated task yet',
    no_task_pending: 'No task is waiting for feedback',
    own_email_hint: 'Change your own email from your profile page.',
    persons: 'user | users',
    project_role: 'Project role',
    seats_remaining: 'no seats remaining | {count} seat remaining | {count} seats remaining',
    select_person: 'Select a user...',
    self_role_downgrade_button: 'Lower my role',
    team: 'Team',
    title: 'People',
    unactive: 'Inactive',
    guests: 'guest | guests',
    guests_title: 'Guests',
    archived_guests: 'Archived guests',
    archive_guest_confirm: 'Archive this guest? Their comments stay in place, but they no longer appear in the active guests list.',
    archive_guest_error: 'Could not archive this guest. Please try again.',
    email_domain_error: 'This email domain does not exist or cannot receive email.',
    email_exist_error: 'This email is already in use by another user.',
    user_limit_error: 'You have reached your user limit. Please contact our team to upgrade your plan.',
    change_password_for: 'Change password for',
    change_password_error: 'An error occurred while changing password. Please verify the new password.',
    change_password_refused: 'This user\'s password is protected. Only they can change it.',
    disable_2FA: 'Disable 2FA',
    disable_2FA_error: 'An error occurred while disabling two-factor authentication.',
    disable_2FA_refused: 'This user\'s two-factor authentication is protected. Only they can disable it.',
    self_role_downgrade_confirm: 'Lower your own role from {currentRole} to {newRole}? You lose your administrator rights right away: creating productions and managing users will no longer be possible, and only another {currentRole} will be able to restore your role.',
    fields: {
      active: 'Active',
      contract: 'Contract',
      country: 'Country',
      created_at: 'Creation date',
      daily_salary: 'Daily rate',
      departments: 'Departments',
      email: 'Email',
      first_name: 'First name',
      last_name: 'Last name',
      old_password: 'Current password',
      password: 'New password',
      password_2: 'New password (repeat)',
      phone: 'Phone',
      position: 'Position',
      role: 'Role',
      seniority: 'Seniority',
      studio: 'Studio'
    },
    list: {
      active: 'Active',
      contract: 'Contract',
      country: 'Country',
      departments: 'Departments',
      email: 'Email',
      expiration: 'Expiration',
      name: 'Name',
      position: 'Position',
      phone: 'Phone',
      role: 'Role',
      salary: 'Salary',
      seniority: 'Seniority',
      studio: 'Studio'
    },
    position: {
      artist: 'Artist',
      supervisor: 'Supervisor',
      lead: 'Lead'
    },
    seniority: {
      junior: 'Junior',
      mid: 'Mid',
      senior: 'Senior'
    },
    role: {
      all: 'All roles',
      admin: 'Studio manager',
      client: 'Client',
      manager: 'Production manager',
      supervisor: 'Supervisor',
      user: 'Artist',
      undefined: '',
      vendor: 'Vendor'
    },
    contract: {
      'open-ended': 'Open-ended',
      'fixed-term': 'Fixed-term',
      'short-term': 'Short-term',
      freelance: 'Freelance',
      apprentice: 'Apprentice',
      internship: 'Internship'
    }
  },

  preview_room: {
    join_room: 'Join review room',
    leave_room: 'Leave room'
  },

  playlists: {
    add_assets: 'Add assets',
    add_selection: 'Add selection',
    add_sequences: 'Add sequences',
    add_shots: 'Add shots',
    add_edits: 'Add edits',
    add_episodes: 'Add episodes',
    add_sequence: 'Add entire sequence',
    add_episode: 'Add entire episode',
    add_movie: 'Add entire movie',
    add_all_assets: 'Add all assets',
    add_asset_type: 'Add entire asset type',
    apply_task_type_change: 'This will set the last revision for the given task type on all entities.',
    change_task_type_error: 'An error occurred while changing the task type.',
    update_versions_title: 'Update selected versions',
    update_to_latest_version: 'Update to latest version',
    update_to_latest_version_help:
      'Set the latest revision for each entity, keeping its current task type.',
    available_build: 'Available builds',
    build_daily: 'Daily pending',
    build_weekly: 'All pending',
    build_mp4: 'Build .mp4',
    building: 'Building...',
    client_playlist: 'Client playlist',
    clients_to_notify: 'Clients to notify',
    comparing_missing_plan: 'Entity missing for current type',
    create_for_selection: 'Generate a playlist from selected tasks',
    create_for_selection_error: 'An error occurred while generating the playlist.',
    create_title: 'Create playlist',
    created: 'Playlist “{name}” created.',
    created_at: 'Created at:',
    delete_text: 'Are you sure you want to remove {name} from your database?',
    delete_error: 'An error occurred while deleting this playlist.',
    download_csv: 'Download .csv',
    download_zip: 'Download .zip',
    edit_error: 'An error occurred while saving this playlist. Are you sure there is no playlist with a similar name?',
    edit_title: 'Edit playlist',
    failed: 'Failed',
    filter_task_type: 'Filtered by task type',
    for_client: 'The client',
    for_studio: 'The studio',
    loading_error: 'A server error occurred. Playlists cannot be loaded.',
    mute: 'Mute',
    new_playlist: 'Add a playlist',
    notify_clients: 'Notify clients',
    share: 'Share',
    share_modal: {
      title: 'Share playlist',
      description: 'Generate a link to share this playlist with external reviewers. Anyone with the link can view the playlist and post comments without needing a Kitsu account. You can set an expiration date and revoke access at any time.',
      active_links: 'Active links',
      create_new: 'Create a new link',
      expiration: 'Expiration date (optional)',
      can_comment: 'Allow comments',
      can_download: 'Allow .zip download',
      generate: 'Generate a new link',
      copy: 'Copy link',
      open: 'Open link in a new tab',
      revoke: 'Revoke link',
      revoke_confirm: 'Revoke this link? Anyone using it will lose access.',
      no_links: 'No share links yet. Create one below to give external reviewers access.',
      add_link: 'Add a new link',
      invite: 'Invite by email',
      invite_recipients: 'Recipients',
      invite_placeholder: 'Type an email and press Enter, or pick a client',
      invite_add_email: 'Add this email',
      invite_message_label: 'Custom message (optional)',
      invite_message_placeholder: 'A short note that will be added to the email',
      invite_send: 'Send invitations',
      invite_sent: '{count} invitation sent | {count} invitations sent',
      invite_invalid_email: 'That email address is not valid.',
      invite_error: 'An error occurred while sending the invitations.',
      expires: 'Expires',
      no_expiration: 'No expiration',
      comments_enabled: 'Comments enabled',
      download_enabled: '.zip download enabled',
      comments_disabled: 'Comments disabled',
      error: 'An error occurred while creating the share link.'
    },
    notify_clients_description: 'Inform clients of the selected studio that your playlist is ready. This operation will create a notification for them.',
    notify_clients_error: 'An error occurred while notifying clients.',
    no_build: 'No build',
    no_clients_to_notify: 'There are no clients to notify.',
    no_playlist: 'There are currently no playlists for this production or episode.',
    playlist_not_found: 'This playlist cannot be found. It may have been deleted.',
    no_preview: 'No preview',
    not_a_picture: 'This preview is not a picture.',
    notify_clients_success: 'The notification has been sent successfully.',
    select_task_type: 'Change task type for all entities',
    title: 'Playlists',
    unmute: 'Unmute',
    updated_at: 'Updated at:',
    remove: 'remove',
    view_as_playlist: 'View as playlist',
    view_created: 'View playlist',
    volume_level: 'Volume: {level}%',
    fields: {
      name: 'Name',
      created_at: 'Creation date',
      for_entity: 'Select entity to display',
      for_client: 'To be shared with',
      updated_at: 'Update date'
    },
    actions: {
      annotation: 'Annotation',
      annotation_draw: 'Draw annotations',
      annotation_text: 'Double-click the preview to add some text',
      annotation_delete: 'Delete annotation',
      annotation_erase: 'Erase annotation',
      annotation_redo: 'Redo annotation',
      annotation_shape: 'Shape',
      annotation_shape_arrow: 'Arrow',
      annotation_shape_circle: 'Circle',
      annotation_shape_rectangle: 'Rectangle',
      annotation_shape_whiteboard: 'Whiteboard',
      annotation_undo: 'Undo annotation',
      annotation_huge: 'Huge',
      annotation_big: 'Big',
      annotation_medium: 'Medium',
      annotation_small: 'Small',
      annotation_tiny: 'Tiny',
      annotation_zoom_pan: 'Reset zoom',
      onion_skin: 'Onion skin frames',
      onion_skin_off: 'Off',
      change_task_type: 'Change task type',
      current_time: 'Position in the video',
      comments: 'Show/hide comments',
      delete: 'Delete playlist',
      default: 'default',
      download: 'Download playlist',
      download_file: 'Download file',
      edit: 'Edit playlist',
      entity_list: 'Show/hide entity list',
      entity_index: 'Index of the current entity in the playlist',
      entities_number: 'Number of entities in the playlist',
      exit_play_full: 'Exit full movie playing',
      frame_number: 'Frame number',
      files_add: 'Add a file to the revision',
      files_delete: 'Delete and remove the file from the revision',
      files_next: 'Next file for this revision',
      files_position: 'File index for this revision',
      files_previous: 'Previous file for this revision',
      fullscreen: 'See file in full screen',
      looping: 'Loop on current video',
      mute: 'Mute',
      max_duration: 'Video duration',
      next_frame: 'Next frame',
      next_shot: 'Next entity',
      open_link: 'Open link',
      overlay: 'Overlay',
      pause: 'Pause',
      play: 'Play',
      playlist_list: 'Show/hide playlist list',
      previous_frame: 'Previous frame',
      previous_shot: 'Previous entity',
      save_playlist: 'Save playlist',
      see_original_file: 'Open original file in a new tab',
      select_background: 'Select a background',
      select_animation: 'Select an animation',
      side_by_side: 'Side by side',
      speed: 'Change speed',
      split_screen: 'Compare with other task types',
      switch_ld: 'Switch to low definition',
      switch_hd: 'Switch to high definition',
      toggle_annotations: 'Show/hide annotations when the movie is paused',
      toggle_laser: 'Enable/disable drawing laser mode',
      toggle_environment_skybox: 'Show/hide skybox background',
      toggle_playing_annotations: 'Show/hide annotations while playing movies',
      toggle_waveform: 'Show/hide movie waveform',
      toggle_wireframe: 'Enable/disable wireframe rendering',
      unmute: 'Unmute'
    }
  },

  productions: {
    closed_name: '{name} (closed)',
    current: 'Selected production',
    delete_text: 'Are you sure you want to remove {name} from your database? Please confirm by typing the name of the production you want to delete in the text field.',
    delete_error: 'An error occurred while deleting this production. Some of its data may already be deleted. Please contact our support team.',
    delete_refused: 'The server refused the deletion. Only studio managers can delete a production, and only once it is closed.',
    delete_unconfirmed: 'The server did not confirm the deletion, which may still be running in the background. Reload the page in a few minutes to check the result before trying again.',
    edit_error: 'An error occurred while editing the production. Please contact our support team.',
    edit_title: 'Edit production',
    hide_stats: 'Hide stats',
    new_production: 'Add a production',
    number: 'production | productions',
    open_productions: 'My productions',
    picture: 'Change picture',
    remove_picture: 'Remove picture',
    show_stats: 'Show stats',
    title: 'Productions',

    clients: {
      access_description: 'These settings choose what clients of this production see, preview account included.',
      access_playlist_version: 'Version change in playlists',
      access_playlist_version_description: 'Clients can switch a playlist entry to another version. The change is not saved: it lasts for their session.',
      access_stats: 'Statistics pages',
      access_stats_description: 'Clients can open the statistics pages of this production.',
      access_task_list: 'Asset, shot, and edit lists',
      access_task_list_description: 'Clients can open the asset, shot, and edit lists and their pages.',
      access_task_list_hint: 'The lists are hidden from clients. The task types below still apply to statistics.',
      access_task_panel: 'Task panel',
      access_task_panel_description: 'Comments and previews beside the lists. Clients can still comment from playlists.',
      access_task_types_description: 'Task types left unchecked have no column for clients.',
      access_task_types_title: 'Task types shown to clients',
      access_title: 'Client access',
      block: 'Block now',
      blocked: 'Blocked',
      copy: 'Copy',
      create: 'Create preview account',
      delete: 'Delete',
      delete_button: 'Delete the account',
      delete_confirm: 'Delete the preview account of this production?',
      description:
        'See Kitsu exactly as a client, read-only, not counted as a seat.',
      error: 'An error occurred while updating the preview account.',
      isolation_description: 'Each client only sees their own comments and the ones shared with clients, not those of other clients.',
      isolation_title: 'Client isolation',
      metadata_description: 'Checked metadata columns are shown to clients in the asset and shot lists.',
      metadata_empty: 'This production has no metadata.',
      metadata_title: 'Metadata visible to clients',
      open_for_hour: 'Open for 1 hour',
      open_until: 'Open until {time}',
      password: 'Password (shown once)',
      password_hint:
        'Copy it now. Log in with this email in a private window.',
      preview_title: 'Preview account',
      regenerate: 'Regenerate password',
      save_error: 'An error occurred while saving the settings.',
      statuses_description:
        'Clients can set the checked statuses when they comment. By default, each status follows the studio setting.',
      statuses_empty: 'This production has no task status.',
      statuses_overridden: 'Set for this production',
      statuses_studio_default: 'Studio default',
      statuses_title: 'Statuses available to clients',
      statuses_use_studio_default: 'Reset all to studio defaults',
      team_description: "People with the client role in this production's team.",
      team_empty: 'No client in the team.',
      team_title: 'Clients of the team',
      title: 'Clients',
      unavailable:
        'Preview accounts need local authentication with passwords. Otherwise, create a regular client account.'
    },

    creation: {
      add_assets: 'Add assets (optional)',
      add_asset_types: 'Add asset types',
      add_asset_types_description: 'Add asset types to your production',
      add_assets_description: 'Add or import the assets for your production.',
      add_shots: 'Add shots (optional)',
      add_shots_description: 'Add or import the shots for your production.',
      assets_to_import: 'assets to import',
      create_production: 'Create production',
      create_button: 'All done, let\'s go 🚀',
      create_button_disabled: 'Please complete the form',
      error: 'An error occurred while creating the production',
      errorImportingAssets: 'An error occurred while importing your assets. The production has been created though!',
      errorImportingShots: 'An error occurred while importing your shots. The production has been created though!',
      error_setup: 'An error occurred while setting up the production. The production has been created though!',
      explanation_date: 'These dates are needed to set up your schedule.',
      explanation_type: 'Selecting TV show will split the production into episodes.',
      explanation_video: 'These settings are used to normalize the uploaded videos.',
      give_a_name: 'Give your production a name',
      give_a_name_description: 'Start by giving your production a meaningful name.',
      choose_template: 'Apply a production template (optional)',
      choose_template_description: 'Pick a template to pre-fill task types, task statuses, asset types, metadata and settings. Leave empty to configure the production from scratch.',
      no_template: 'No template',
      import_assets_button: 'Import assets',
      import_shots_button: 'Import shots',
      new_project: 'New production',
      open_production: 'Open the production',
      placeholder_name: 'My awesome production',
      placeholder_fps: '25',
      placeholder_ratio1: '16',
      placeholder_ratio2: '9',
      placeholder_resolution1: '1920',
      placeholder_resolution2: '1080',
      production_settings: 'Set your production parameters',
      production_settings_description: 'Define your production type, the format of your video previews and schedule your production.',
      select_asset_task_type: 'Select asset task types',
      select_asset_task_type_description: 'These task types define the building steps of your assets.',
      select_shot_task_type: 'Select shot task types',
      select_shot_task_type_description: 'These task types define the building steps of your shots.',
      select_task_status: 'Select task statuses',
      select_task_status_description: 'Select the task statuses you will use during the production.',
      start_and_end_dates: 'Start and end dates',
      shots_to_import: 'shots to import'
    },

    fields: {
      code: 'Short name',
      end_date: 'End date',
      episode_span: 'Episode spacing',
      fps: 'FPS',
      hd_bitrate_compression: 'High definition movie bitrate (Mbit/s)',
      hd_bitrate_short: 'HD Mbit/s',
      is_clients_isolated: 'Isolate client comments (not visible to each other)',
      is_frame_in_numbering: 'Start the player frame counter at the frame in',
      is_preview_download_allowed: 'Allow artists to download previews',
      is_publish_default: 'Open the comment widget in publish mode by default for artists',
      is_set_preview_automated: 'Set new preview as entity thumbnail automatically',
      is_single_preview_per_revision: 'Allow only one preview file per revision',
      ld_bitrate_compression: 'Low definition movie bitrate (Mbit/s)',
      ld_bitrate_short: 'LD Mbit/s',
      max_retakes: 'Maximum number of retakes',
      name: 'Name',
      nb_episodes: 'Number of episodes',
      homepage: 'Homepage (first page displayed)',
      ratio: 'Ratio',
      resolution: 'Resolution',
      revision_padding: 'Revision number padding (0 = no padding)',
      start_date: 'Start date',
      status: 'Status',
      style: 'Style',
      type: 'Type'
    },

    home: {
      access_failed: 'Could not load the requested production. Please try again.',
      access_forbidden: 'You don\'t have access to the requested production. Contact your site admin to obtain access.',
      access_missing: 'The requested production was not found.',
      all_playlists: 'All playlists',
      all_stats: 'All statistics',
      create_new: 'Create a new production',
      empty: 'You don\'t have any open productions. How about creating a new one?',
      favorite: 'Favorite',
      latest_playlists: 'Latest playlists',
      no_playlist: 'No playlist yet',
      no_prod_for_client: 'You don\'t have access to any productions. Contact your site admin to obtain access.',
      no_progress: 'No task yet',
      no_task: 'You have no task assigned. Consult with your supervisor to see what you can do!',
      progress: 'Progress',
      studio_productions: '{studio} productions',
      title: 'My productions',
      welcome: 'Welcome to Kitsu',
      welcome_text: 'This is where {studio} shares its work with you. Follow the progress of each production, watch the latest playlists and leave your feedback.',
      welcome_title: 'Welcome to {studio}',
    },

    metadata: {
      add_column: 'Add the column',
      applies_to_all_projects:
        'This column is added to every open production. Each production can have its own value in the list view.',
      add_new_values: 'There are currently no available values.',
      available_values: 'Available values',
      boolean: 'Checkbox',
      built_in_name: 'A built-in field already uses this name.',
      taken_name: 'Another column already uses this name.',
      checklist: 'Checklist',
      choices: 'List of values',
      date: 'Date',
      delete_list_column_text:
        'This will remove the column “{name}” from all open productions, including stored values. Continue?',
      delete_task_text:
        'Are you sure you want to delete this column and related data for all tasks of this task type?',
      delete_asset_text:
        'Are you sure you want to delete this column and related data for all assets of this production?',
      delete_edit_text:
        'Are you sure you want to delete this column and related data for all edits of this production?',
      delete_episode_text:
        'Are you sure you want to delete this column and related data for all episodes of this production?',
      delete_sequence_text:
        'Are you sure you want to delete this column and related data for all sequences of this production?',
      delete_shot_text:
        'Are you sure you want to delete this column and related data for all shots of this production?',
      delete_error: 'An error occurred while deleting this metadata column.',
      edit_title: 'Edit metadata column',
      error: 'An error occurred while adding the metadata column. Make sure there is no column with a similar name and that all fields are filled. If the problem persists, please contact the support team.',
      number: 'Number',
      person: 'Person',
      string: 'Text',
      textarea: 'Long text',
      tags: 'List of tags',
      url: 'Link',
      title: 'Add metadata column'
    },

    brief: {
      edit_error: 'An error occurred while editing the brief.',
      empty: 'There is no brief yet. How about creating one?',
      title: 'Brief'
    },

    homepage: {
      'assets': 'Assets',
      'shots': 'Shots',
      'sequences': 'Sequences'
    },

    video: {
      bitrate_default: 'Default: {value} Mbit/s',
      bitrate_default_max: 'Default and maximum: {value} Mbit/s',
      bitrate_explanation: 'A higher bitrate gives a sharper image but heavier files that are slower to load.',
      bitrate_max: 'Maximum: {value} Mbit/s',
      bitrate_size: 'About {size} MB per minute',
      bitrates: 'Bitrates',
      encoding_explanation: 'Uploaded videos are converted to this frame rate, ratio and resolution; existing previews are not re-encoded.',
      encoding_title: 'Encoding',
      frame_in_description: "The player counter starts at the shot's frame in instead of 1.",
      hd_bitrate_description: 'Full-resolution version, played in HD mode and used for downloads.',
      ld_bitrate_description: 'Lighter version, 1280 pixels wide, played in LD mode.',
      ld_bitrate_max: 'Maximum: {value} Mbit/s (HD bitrate)',
      next_uploads_only: 'Changes apply to the next uploads only: existing previews are not re-encoded.',
      previews_title: 'Previews',
      restore_default: 'Restore default',
      revision_padding_description: 'Adds leading zeros to revision numbers, for example 3 shows v001.',
      task_type_bitrates: 'Leave empty to use the bitrates of the video tab.',
      task_type_ld_bitrate_max: 'Maximum: the HD bitrate of the task type',
      title: 'Video'
    },
    parameters: {
      comments_and_retakes: 'Comments and retakes',
      general_title: 'General',
      max_retakes_description: 'Artists cannot set a retake status once a task reaches this number of retakes. 0 means no limit.',
      publish_default_description: 'Artists see the publish form instead of the comment form when they open a task.',
      title: 'Parameters',
      save: {
        button: 'Confirm'
      }
    },

    settings_menu: {
      production: 'Production',
      workflow: 'Workflow'
    },
    status: {
      closed: 'Closed',
      open: 'Open',
      active: 'Open',
      archived: 'Closed'
    },

    style: {
      '2d': '2D animation',
      '2dpaper': '2D animation (paper)',
      '3d': '3D animation',
      '2d3d': '2D/3D animation',
      ar: 'Augmented reality',
      archviz: 'Archviz',
      commercial: 'Commercial',
      catalog: 'Catalog',
      immersive: 'Immersive experience',
      motion_design: 'Motion design',
      nft: 'NFT collection',
      stop_motion: 'Stop motion',
      vfx: 'VFX',
      video_game: 'Video game',
      vr: 'Virtual reality'
    },

    type: {
      short: 'Short',
      featurefilm: 'Feature film',
      tvshow: 'TV show',
      assets: 'Only assets',
      shots: 'Only shots'
    },

    usage: {
      closed_and_templates_only: 'Closed productions and production templates only',
      closed_only: 'Closed productions only',
      delete_blocked: '{name} cannot be deleted while these productions or production templates use it. Open their settings to remove it from them.',
      empty_selection: '{count} production has no selection in its settings: it shows the whole list. | {count} productions have no selection in their settings: they show the whole list.',
      none: 'None',
      not_linked: 'No production or production template has it in its settings',
      templates: 'Production templates',
      templates_only: 'Production templates only',
      title: 'Where {name} is used'
    }
  },

  profile: {
    change_avatar: 'Change avatar',
    clear_avatar: 'Remove avatar',
    date_format: 'Date format',
    first_day_of_week: 'First day of the week',
    first_day_of_week_automatic: 'Automatic ({day})',
    info_title: 'Information',
    language: 'Language',
    notifications_title: 'Notifications',
    notifications_enabled: 'Email notifications enabled',
    notifications_slack_enabled: 'Slack notifications enabled',
    notifications_slack_user: 'Slack member ID',
    notifications_mattermost_enabled: 'Mattermost notifications enabled',
    notifications_mattermost_user: 'Mattermost username',
    notifications_discord_enabled: 'Discord notifications enabled',
    notifications_discord_user: 'Discord username',
    password_title: 'Change password',
    timezone: 'Timezone',
    title: 'Your profile',
    use_12_hour_clock: '12-hour clock (AM/PM)',
    webhook_error: 'the webhook mattermost does not correspond to a hook',
    avatar: {
      title: 'Change avatar',
      error_upload: 'There was an error while uploading the picture.',
      intro: 'Pick a photo, then drag and zoom to frame it.',
      drop_or_click: 'Click or drop a photo here',
      preview: 'Preview',
      preview_hint: 'Drag to reposition, use the slider to zoom.',
      replace: 'Choose another photo',
      updating: 'Updating...',
      removing: 'Removing...'
    },
    change_password: {
      button: 'Change password',
      error: 'An error occurred while changing password. Please verify your current password.',
      success: 'Your password was successfully changed!',
      unvalid: 'Your new password confirmation doesn\'t match or your password is too short (at least 8 characters are expected).'
    },
    two_factor_authentication: {
      title: 'Two-factor authentication',
      description: 'Two-factor authentication (<abbr title="Two-Factor Authentication">2FA</abbr>) adds an extra layer of security to your account. When enabled, you will need to provide a second form of verification in addition to your password each time you log in. You can use an authenticator app (<abbr title="Time-based One-Time Password">TOTP</abbr>), email verification (<abbr title="One-Time Password">OTP</abbr>), or a hardware security key (<abbr title="Fast IDentity Online">FIDO</abbr>) as your second factor.',
      mandatory: 'Your organization requires two-factor authentication. Please enable at least one method to continue.',
      enabled: 'Two-factor authentication enabled',
      status_enabled: 'Enabled',
      status_disabled: 'Disabled',
      scan_qrcode: 'Please scan this QR code in your TOTP application.',
      otp_secret: 'OTP secret',
      totp: {
        name: 'Authenticator app',
        description: 'Use a TOTP app like Google Authenticator, Authy or 1Password.',
        button_enable: 'Enable TOTP',
        button_disable: 'Disable TOTP',
        button_validate_disable: 'Validate and disable TOTP',
        button_validate: 'Validate and enable TOTP',
        error_enable: 'An error occurred while enabling TOTP.',
        error_disable: 'An error occurred while disabling TOTP.'
      },
      email_otp: {
        name: 'Email',
        description: 'Receive a one-time code by email each time you log in.',
        button_enable: 'Enable OTP via email',
        button_disable: 'Disable OTP via email',
        button_validate_disable: 'Validate and disable OTP via email',
        button_validate: 'Validate and enable OTP via email',
        error_enable: 'An error occurred while enabling OTP via email.',
        error_disable: 'An error occurred while disabling OTP via email.',
        new_code_sent: 'A new code was sent by email. Only the code from the most recent email works.'
      },
      fido: {
        name: 'Security key',
        description: 'Use a hardware key (YubiKey) or a platform authenticator (Touch ID, Windows Hello).',
        device_name: 'FIDO device name',
        registered_devices_title: 'Registered FIDO devices:',
        delete_device: 'Delete {name}',
        button_register: 'Register new FIDO device',
        error_register: 'An error occurred while registering FIDO device.',
        error_unregister: 'An error occurred while unregistering FIDO device.',
        button_unregister: 'Validate and unregister FIDO device'
      },
      recovery_codes: {
        title: 'Recovery codes',
        button_new: 'Get new recovery codes',
        button_validate: 'Validate and get new recovery codes',
        warning: 'Keep your recovery codes in a safe place. These codes are your last resort for accessing your account if you lose your password and second factors. If you cannot find these codes, you will lose access to your account.',
        error_new: 'An error occurred while generating new recovery codes'
      }
    },
    save: {
      button: 'Save changes',
      error: 'An error occurred while saving changes',
      error_email: 'Your email was not changed. Please verify your current password.'
    }
  },

  settings: {
    available_items: 'Available items',
    change_logo: 'Change logo',
    integrations: 'Integrations',
    import_from_production: 'Import from another production',
    logo: 'Studio logo',
    preferences_title: 'Preferences',
    no_more_available_items: 'There are no more items available to add.',
    remove_logo: 'Remove studio logo',
    remove_logo_error: 'Could not remove the studio logo. Please try again.',
    set_logo: 'Set studio logo',
    title: 'Settings',
    webhook_error: 'An error occurred while posting webhook',
    fields: {
      name: 'Studio name',
      hours_by_day: 'Hours per day',
      working_days: 'Working days',
      working_days_closures: 'Public holidays and closures:',
      slack_token: 'Slack token (optional)',
      mattermost_webhook: 'Mattermost webhook (optional)',
      discord_token: 'Discord token (optional)',
      timesheets_locked: 'Lock artist timesheets older than 1 week',
      use_original_name: 'Use original file name for downloads',
      show_hd_default: 'Show movies with HD quality by default (slower)',
      format_duration_in_hours: 'Display durations and estimations in hours',
      dark_theme_by_default: 'Use dark theme by default'
    },
    production: {
      empty_list: 'The list is currently empty. It means that all data from the main settings are available to users. Add some entries to limit choices for this production.',
      empty_automation_list: 'There is no automation set for this production.',
      empty_board: 'Add task statuses first to configure their visibility on the board.',
      empty_backgrounds: 'No background linked. Pick one from the list above to add it.',
      empty_metadata: 'No metadata descriptor defined for this entity type yet.'
    },
    save: {
      button: 'Save settings',
      error: 'A server error occurred while saving settings'
    }
  },

  share: {
    error_title: 'Link not available',
    error_text: 'This shared link is invalid, expired or has been revoked.',
    guest_error:
      'We could not sign you in. Check your connection and try again. If the problem persists, please contact the support team.',
    identity_description: 'Enter your name to join the review session. You will be able to view the playlist and leave comments.',
    your_name: 'Your name',
    name_placeholder: 'John Doe',
    enter_review: 'Enter review',
    review_session: 'Review session',
    no_preview: 'No preview',
    no_comments_yet: 'No comments yet.',
    comment_placeholder: 'Leave a comment...',
    comments_disabled: 'Comments are disabled for this link.',
    download_preview: 'Download preview',
    identity_required: 'You need to enter your name before posting.',
    no_status_available: 'No task statuses are configured for this production.',
    logout: 'Leave review session',
    attachments_error:
      'The comment is posted, but its attachments could not be added. Edit the comment to add them again.',
    post_comment_error:
      'Could not post the comment. Please reload the page and try again.',
    kitsu_homepage: 'About Kitsu'
  },

  task_status: {
    add_task_status_placeholder: '+ Add task status',
    add_task_status_to_library: 'Add a task status to the library',
    create: 'Create a task status',
    create_error: 'An error occurred while saving this task status. Are you sure there is no task status with a similar name?',
    delete_text: 'Are you sure you want to remove {name} from your database?',
    delete_error: 'An error occurred while deleting this task status. There may be existing data currently linked to it. Are you sure this task status has no task linked to it?',
    delete_blocked_by_automations: 'Status automations still use this task status, archived ones included. Edit or delete them first.',
    edit_title: 'Edit task status',
    name: 'task status',
    number: 'task status | task statuses',
    new_task_status: 'Add a task status',
    remove_status: 'Remove status {name}',
    production_description: "Only these statuses can be set on this production's tasks.",
    title: 'Task status',
    help: {
      entities: 'Assets, shots, sequences, ...'
    },
    fields: {
      color: 'Color',
      for_concept: 'For concept',
      is_artist_allowed: 'Is artist allowed',
      is_client_allowed: 'Is client allowed',
      is_default: 'Is default',
      is_done: 'Is done',
      is_feedback_request: 'Is feedback request',
      is_retake: 'Has retake value',
      is_wip: 'Is WIP',
      name: 'Name',
      short_name: 'Short name',
      description: 'Description'
    }
  },

  task_types: {
    add_task_type_placeholder: '+ Add task type',
    add_task_type_to_library: 'Add a task type to the library',
    create: 'Create a new task type',
    delete_text: 'Are you sure you want to remove {name} from your database?',
    delete_error: 'An error occurred while deleting this task type. There may be existing data currently linked to it. Are you sure this task type has no task linked to it?',
    delete_blocked_by_automations: 'Status automations still use this task type, archived ones included. Edit or delete them first.',
    delete_blocked_by_links: 'This task type is still used in the schedule or in the workflow of some productions. Detaching it will drop its schedule dates in every production.',
    delete_blocked_by_tasks: 'Tasks still use this task type. Delete or reassign them before removing it.',
    delete_blocked_by_templates: '{name} cannot be deleted while these production templates use it. Open their settings to remove it from them.',
    delete_detach_text: 'These productions use {name}. Deleting it removes it from their workflow and drops its schedule dates in every production.',
    delete_force: 'Detach and delete',
    edit_title: 'Edit task type',
    create_error: 'An error occurred while creating the task type. Please check that there is no task type with a similar name.',
    name_taken: 'Another task type already uses this name: {name} ({entity}).',
    name_taken_archived: 'An archived task type already uses this name: {name} ({entity}).',
    new_task_type: 'Add a task type',
    no_task_types: 'There is no task type for this entity type',
    number: 'task type | task types',
    production_description:
      'Tasks of this production can only use the task types listed here.',
    remaining_tasks:
      '{name} still has {count} task in this production. Removing the task type does not delete it. | {name} still has {count} tasks in this production. Removing the task type does not delete them.',
    remaining_tasks_delete:
      'Also delete this task, with its comments and previews | Also delete these {count} tasks, with their comments and previews',
    remaining_tasks_lock: 'Type {name} to confirm the deletion',
    remaining_tasks_lock_error: 'The name does not match.',
    remove_error: 'Could not remove the task type. Please try again.',
    remove_title: 'Remove the task type',
    select_task_type: 'Select a task type...',
    task_statuses_help:
      'The statuses that the tasks of this type can take. With no status selected, all the statuses of the production are available. A task keeps its current status.',
    title: 'Task types',
    fields: {
      dedicated_to: 'For',
      department: 'Department',
      color: 'Color',
      name: 'Name',
      short_name: 'Short name',
      description: 'Description',
      allow_timelog: 'Timelog',
      priority: 'Priority',
      task_statuses: 'Statuses'
    }
  },

  sequences: {
    all_hidden: 'All sequences are hidden.',
    all_sequences: 'All sequences',
    create: 'Create a sequence',
    edit_error: 'An error occurred while saving this sequence. Are you sure there is no sequence with a similar name?',
    delete_text: 'Are you sure you want to remove {name} from your database? All related shots and previews will also be deleted. Please confirm by typing the sequence name below.',
    delete_error: 'An error occurred while deleting this sequence. There may be existing data currently linked to it. Are you sure this sequence has no shot linked to it?',
    edit_title: 'Edit sequence',
    empty_list: 'There are no sequences in the production. How about creating some?',
    empty_list_read_only: 'There are no sequences in this production.',
    new_sequence: 'New sequence',
    new_sequences: 'Create sequences',
    no_casting: 'The sequence casting is empty.',
    number: 'sequence | sequences',
    stats_title: 'Sequence stats',
    title: 'Sequences',
    tasks: 'Tasks',
    fields: {
      name: 'Name',
      description: 'Description',
      person: 'Person',
      time_spent: 'Time',
      placeholder: 'SQ01'
    }
  },

  edits: {
    all_edits: 'All edits',
    cancel_text: 'Are you sure you want to archive {name}?',
    create: 'Create an edit',
    creation_explanation: 'Upload an edit file to create a new edit',
    delete_text: 'Are you sure you want to remove {name} from your database?',
    delete_error: 'An error occurred while deleting this edit. There may be existing data currently linked to it.',
    delete_for_selection: 'Delete the selected edit | Delete the {nbSelectedEdits} selected edits',
    delete_for_selection_error: 'An error occurred while deleting the selected edits.',
    delete_for_selection_hard_text: 'Are you sure you want to permanently remove the selected edits? All related tasks, comments and previews will also be deleted. Please confirm by typing \'DELETE\' below.',
    delete_for_selection_hard_lock_text: 'DELETE',
    edit_error: 'An error occurred while saving this edit. Are you sure there is no edit with a similar name?',
    edit_success: 'Modifications were saved successfully.',
    edit_title: 'Change edit',
    empty_list: 'There are no edits in the production. How about creating some?',
    empty_list_read_only: 'There are no edits in this production.',
    new_edit: 'New edit',
    new_edits: 'Create edits',
    number: 'edit | edits',
    multiple_delete_error: 'An error occurred while deleting an edit. There may be existing data currently linked to it. Are you sure there are no tasks linked to a selected edit?',
    restore_text: 'Are you sure you want to restore {name} from your archive?',
    restore_error: 'An error occurred while restoring this edit.',
    tasks: 'Tasks',
    title: 'Edits',
    fields: {
      name: 'Name',
      episode: 'Ep.',
      description: 'Description',
      time_spent: 'Time'
    }
  },

  schedule: {
    already_assigned: 'Already assigned',
    apply_to_prod: 'Apply to production',
    apply_to_prod_button: 'Apply to the production',
    apply_to_prod_confirm: 'Are you sure you want to apply this schedule version to the current production? This will override the current task values.',
    apply_to_prod_error: 'An error occurred while applying the schedule version to the current production.',
    assign: 'Assign to:',
    assign_done: '{count} task planned. | {count} tasks planned.',
    assign_error: 'Could not assign the tasks. Please try again.',
    assign_help_entity_group: 'Pick a sequence, asset type or episode: its entities to plan are listed below, remove the ones to leave out. The button next to the task type also lists the entities already assigned.',
    assign_help_form: 'The task of each entity is planned for one of the assignees within the date range.',
    assign_help_task: 'Change the start date, the estimation and the assignees of the task. The end date is set from the start date and the estimation.',
    assign_help_task_type: 'Pick a task type to list the sequences, shots or assets with a task of that type that nobody is assigned to yet.',
    assign_no_fit:
      '{count} task could not fit in the date range. | {count} tasks could not fit in the date range.',
    batch_schedule: 'Batch schedule tasks',
    confirm_move_children:
      'Moving this bar also changes the dates of {count} sub-item. Continue? | Moving this bar also changes the dates of {count} sub-items. Continue?',
    clear_daily_quota: 'Clear the typed value',
    create_version: 'Create schedule version',
    daily_quota: 'Tasks per assignee per day',
    daily_quota_estimated:
      'Every task has an estimation: the dates follow them, {quota} per assignee per day. A typed value applies to every task, estimations included.',
    daily_quota_help:
      'Empty, the task without an estimation gets the time the estimated ones leave: {quota} per assignee per day. A typed value applies to every task, estimations included: a lower one leaves tasks out of the range, a higher one finishes earlier. | Empty, the {count} tasks without an estimation share the time the estimated ones leave: {quota} per assignee per day. A typed value applies to every task, estimations included: a lower one leaves tasks out of the range, a higher one finishes earlier.',
    delete_version: 'Delete schedule version',
    delete_version_error: 'An error occurred while deleting this schedule version. Please contact our support team.',
    delete_version_message: 'Are you sure you want to delete the schedule version {name}? Please confirm by typing the schedule version name below.',
    drop_forbidden_department: 'Not part of the task department',
    drop_forbidden_inactive: 'Inactive person',
    drop_forbidden_person: 'Person outside your departments',
    drop_forbidden_role: 'No assignment right on this production',
    drop_forbidden_task_type: 'Task type outside your departments',
    drop_forbidden_team: 'Not part of the production team',
    edit_task: 'Edit task',
    edit_version: 'Edit schedule version',
    edit_version_error: 'An error occurred while saving the schedule version. Please try again.',
    edit_version_exist: 'A version with a similar name already exists.',
    export: 'Export schedule',
    export_error: 'An error occurred while exporting data.',
    export_explanation:
      'The export loads the tasks of {count} row, which can take a while on a large production. | The export loads the tasks of the {count} rows shown, which can take a while on a large production.',
    fields: {
      create_from_version: 'Create new or from a version',
      new: 'New schedule',
      name: 'Version name',
      locked: 'Locked version'
    },
    force_unassign: 'Override previous assignments',
    force_unassign_help: 'Removes the current assignees of these tasks before assigning the people above.',
    hours: 'h',
    inactive: 'Inactive',
    md: 'md',
    milestone: {
      add: 'Add a milestone',
      add_milestone: 'Add a milestone on {date}',
      delete_milestone: 'Delete milestone',
      edit_milestone: 'Edit the milestone on {date}',
      name: 'Name',
      error: 'An error occurred while adding or editing the milestone. Please try again.',
      type: 'Type',
      color: 'Color',
      types: {
        kickoff: 'Kickoff',
        review: 'Review',
        approval: 'Approval',
        delivery: 'Delivery',
        other: 'Other'
      }
    },
    mode: 'View mode',
    mode_prev: 'Forecast',
    mode_real: 'Real',
    move_children_button: 'Move with the sub-items',
    nb_tasks_out_of_range:
      '{count} task outside the dates shown | {count} tasks outside the dates shown',
    nb_undated_tasks: '{count} task without dates | {count} tasks without dates',
    new_version: 'New version',
    next_day: 'Next day',
    next_month: 'Next month',
    next_week: 'Next week',
    next_year: 'Next year',
    no_assignee: 'No assignable person',
    no_entity: 'No assignable entity',
    no_task: 'No task',
    period_unit: 'Arrow step',
    plan_asset_type_tasks: 'Schedule tasks for this asset type',
    plan_entity_tasks: 'Schedule its tasks',
    plan_sequence_tasks: 'Schedule tasks for this sequence',
    previous_day: 'Previous day',
    previous_month: 'Previous month',
    previous_week: 'Previous week',
    previous_year: 'Previous year',
    production_dates_locked:
      'Only studio managers and production managers can change the production dates.',
    reset_list: 'Reset list',
    save_task_error: 'Could not save the task. Please try again.',
    select_entity_group: 'Select a group of entities',
    select_task_type: 'Select a task type',
    show_assigned: 'Show assigned entities',
    step_day: '1 day',
    step_month: '1 month',
    step_week: '1 week',
    title: 'Schedule',
    title_main: 'Main schedule',
    today: 'Today',
    version: 'Version',
    versions: {
      reference: 'Reference forecast',
      from: 'from',
      locked: 'locked',
      canceled: 'canceled'
    },
    week_number: 'Week {number}',
    week_range: '{start} to {end}',
    zoom_days: 'Days ({size})',
    zoom_full_project: 'Full project',
    zoom_level: 'Zoom level',
    zoom_weeks: 'Weeks'
  },

  team_schedule: {
    busy: 'Busy on another production',
    empty:
      'No person matches the current filters. Try widening the studio, department or production filters.',
    no_assignment_role: 'You cannot assign tasks on this production.',
    no_department_task_type:
      'No task type of your departments matches the production filter.',
    person_placeholder: 'Select a person...',
    show_inactive: 'Show inactive people',
    title: 'Schedule',
    title_main: 'Team schedule'
  },

  quota: {
    average: 'Average',
    count: 'Count',
    count_label: 'Count unit',
    compute_mode: 'Compute mode',
    day: 'Day',
    detail_label: 'Detail level',
    details_name: 'Name',
    details_seconds: 'Seconds',
    details_frames: 'Frames',
    done_date: 'Approval date',
    drawings: 'Drawings',
    feedback_date: 'Feedback date',
    explanation_feedback: 'The shot is considered complete on the first feedback request. Its number of frames is added to the quotas for that day.',
    explanation_done: 'The shot is considered complete on the last approval. Its number of frames is added to the quotas for that day.',
    explanation_weighted: 'Shots are considered complete upon the first feedback request. Then, quotas are weighted based on the time spent on the task, as recorded in the artist\'s timesheet.\n\nIf no time is recorded, it is assumed that:\n* The task started at the first status change to WIP.\n* The task was completed on the day the feedback request was made.\n* The completed frames are distributed evenly among all working days between the start and end dates.',
    explanation_weighteddone: 'Shots are considered complete upon the last approval. Then, quotas are weighted based on the time spent on the task, as recorded in the artist\'s timesheet.\n\nIf no time is recorded, it is assumed that:\n* The task started at the first status change to WIP.\n* The task was completed on the day it was approved.\n* The completed frames are distributed evenly among all working days between the start and end dates.',
    export_quotas: 'Export quotas',
    frames: 'Frames',
    highlight_quotas: 'Highlight quotas below:',
    month: 'Month',
    month_label: 'Month',
    no_quota: 'There is no quota for this selection.',
    name: 'Name',
    quota_day: 'Quotas per day',
    quota_week: 'Quotas per week',
    quota_month: 'Quotas per month',
    seconds: 'Seconds',
    year_label: 'Year',
    title: 'Quotas',
    type_label: 'Type',
    weight: 'Weight',
    weighted: 'Weighted (feedback)',
    weighted_done: 'Weighted (approval)',
    week: 'Week'
  },

  shots: {
    casting: 'Shot casting',
    cancel_text: 'Are you sure you want to archive {name}?',
    create: 'Create a shot',
    creation_explanation: 'To add shots, you first need to create an episode and a sequence. Type an episode name at the bottom of the left column, then click "Add" to create a new episode. Select this episode and repeat the same operation for the sequence. Finally, select a sequence and type a shot name in the field at the bottom of the right column. Click the "Add" button below. Your first shot is now created. You can add many more! If it\'s not a TV show, you can directly create a sequence.',
    delete_for_selection: 'Delete the selected shot | Delete the {nbSelectedShots} selected shots',
    delete_text: 'Are you sure you want to remove {name} from your database?',
    delete_error: 'An error occurred while deleting this shot. There may be existing data currently linked to it. Are you sure this shot has no task linked to it?',
    edit_success: 'Shot {name} successfully edited.',
    delete_for_selection_hard_text: 'Are you sure you want to permanently remove the selected shots? All related tasks, comments and previews will also be deleted. Please confirm by typing \'DELETE\' below.',
    delete_for_selection_hard_lock_text: 'DELETE',
    edit_fail: 'Creation or edit failed, an error occurred. Make sure that you are not renaming the shot with a name already listed for a given sequence.',
    edit_title: 'Edit shot',
    empty_list: 'There are no shots in the production. How about creating some?',
    empty_list_read_only: 'There are no shots in this production.',
    episodes: 'Episodes',
    get_frames_from_previews: 'Set frame numbers from previews',
    get_frames_from_previews_description: 'Select a task type to extract the frame numbers from the latest published movie previews.',
    get_frames_from_previews_error: 'There was an error while extracting the frame numbers from the task type previews. Please contact our support team.',
    history: 'Shot values history',
    multiple_delete_error: 'An error occurred while deleting a shot. There may be existing data currently linked to the shot. Are you sure there is no task linked to a selected shot?',
    new_shot: 'New shot',
    new_shots: 'Create shots',
    no_casting: 'The shot casting is empty.',
    number: 'shot | shots',
    new_success: 'Shot {name} successfully created.',
    numbering_step: 'Numbering step',
    set_frames: 'Set the frame numbers',
    single_tab: 'Single',
    bulk_tab: 'Bulk',
    bulk_error: 'The bulk creation failed. Please try again.',
    add_error: 'The creation failed. Please try again.',
    bulk_created:
      '{count} shot created: {first}. | {count} shots created: {first} to {last}.',
    bulk_generate: 'Generate',
    bulk_invalid_start: 'Start name must end with a number.',
    bulk_preview_empty:
      'Fill in the start, count, and step fields to see the shots to create.',
    restore_text: 'Are you sure you want to restore {name} from your archive?',
    restore_error: 'An error occurred while restoring this shot.',
    sequences: 'Sequences',
    show_timecode: 'Show in and out as timecodes',
    tasks: 'Shot tasks',
    title: 'Shots',
    wrong_file_duration: 'The duration of one of the uploaded video files doesn\'t match the expected duration of the current shot.',
    fields: {
      description: 'Description',
      nb_drawings: 'Drawings',
      nb_frames: 'Frames',
      episode: 'Episode',
      frame_in: 'Frame in',
      frame_out: 'Frame out',
      fps: 'FPS',
      max_retakes: 'Max rtks',
      name: 'Name',
      person: 'Modifier',
      placeholder: 'SH01',
      start: 'Start',
      count: 'Count',
      step: 'Step',
      production: 'Prod',
      resolution: 'Resolution',
      sequence: 'Sequence',
      time_spent: 'Time'
    }
  },

  server_down: {
    retrying: 'Kitsu keeps trying and will take you back to your page as soon as the API answers.',
    text: 'Please contact our support team or your system administrator to understand what is going wrong.',
    title: 'Kitsu encountered an error while reaching its data API'
  },

  statistics: {
    all: 'All',
    bars: 'Stacked bars',
    count: 'Counts',
    count_mode: 'Count',
    data_mode: 'Data',
    display_mode: 'Display',
    drawings: 'Drawings',
    episode_status: 'Episode status',
    frames: 'Frames',
    heatmap: 'Heatmap',
    only_running: 'Only running',
    pie: 'Pie charts',
    retakes: 'Retakes',
    status: 'Status',
    shots: 'Shots',
    validated: 'validated'
  },

  tasks: {
    all: 'All tasks',
    add_preview: 'Add files for a new preview revision',
    add_preview_error: 'An error occurred while adding preview.',
    add_revision_confirm: 'Add files to publish',
    all_tasks: 'All tasks',
    auto_revision: 'Restore automatic revision number',
    assign: 'Assign to the selected task | Assign to the {nbSelectedTasks} selected tasks',
    assignation_disclaimer: 'If people are missing from the list, it means they are not listed in the team.',
    assign_explanation: 'Select a person to assign...',
    assign_inactive: 'This person is inactive and cannot be assigned.',
    assignation_warning: 'Warning: you won\'t see the result because you are hiding assignments',
    assignation_error: 'There was a problem assigning this person to the selected tasks. Not all tasks were assigned.',
    big_thumbnails: 'Show big thumbnails',
    build_playlist: 'Build playlist from list',
    calendar: 'Calendar',
    change_status_button: 'Change the status',
    confirm_attachments: 'Add files as attachments',
    change_status: 'Post comment',
    change_preview: 'Change preview',
    change_priority: 'Change priority of the selected task | Change priority of the {nbSelectedTasks} selected tasks',
    change_priority_to: 'New priority:',
    change_task_status: 'Change status for the selected task | Change status for the {nbSelectedTasks} selected tasks',
    change_task_status_error: 'An error occurred while updating the selected task. | An error occurred while updating the {count} selected tasks: some of them may have changed. Check them before trying again.',
    clear_all_assignations: 'unassign all',
    clear_assignations: 'unassign from selection',
    client_comments_copied: 'Comments created: {nbCopied}. Tasks without client comment: {nbSkipped}.',
    comment_image: 'Attach files',
    confirm_change_task_status: 'Change the status of the selected task to {status}? | Change the status of the {count} selected tasks to {status}?',
    confirm_post_comment: 'Post the comment on the selected task? | Post the comment on the {count} selected tasks?',
    copy_client_comments: 'Copy the last client comment to the selected task | Copy the last client comment to the {nbSelectedTasks} selected tasks',
    copy_client_comments_error: 'An error occurred while copying the client comments.',
    copy_client_comments_prefix: 'Prefix (optional), e.g. Client feedback:',
    create_for_selection: 'Create a task for each empty cell',
    create_tasks: 'Add tasks',
    create_tasks_all_missing: 'Add all missing ({count})',
    create_tasks_all_missing_empty: 'Add all missing',
    create_tasks_confirm: 'Create the tasks',
    create_tasks_disclaimer: 'If your task type is missing, verify it is listed in the task types section of the production settings.',
    create_tasks_shot: 'Add tasks for current shots',
    create_tasks_shot_explanation: 'You are about to create a new task for each shot of the current production for the given task type. Do you want to continue?',
    create_tasks_shot_failed: 'A server error occurred while creating the tasks.',
    create_tasks_asset: 'Add tasks for current assets',
    create_tasks_asset_explanation: 'You are about to create a new task for each asset of the current production for the given task type. Do you want to continue?',
    create_tasks_asset_failed: 'A server error occurred while creating the tasks.',
    create_tasks_edit: 'Add tasks for current edits',
    create_tasks_edit_explanation: 'You are about to create a new task for each edit of the current production for the given task type. Do you want to continue?',
    create_tasks_edit_failed: 'A server error occurred while creating the tasks.',
    create_tasks_episode: 'Add tasks for current episodes',
    create_tasks_episode_explanation: 'You are about to create a new task for each episode of the current production for the given task type. Do you want to continue?',
    create_tasks_episode_failed: 'A server error occurred while creating the tasks.',
    create_tasks_sequence: 'Add tasks for current sequences',
    create_tasks_sequence_explanation: 'You are about to create a new task for each sequence of the current production for the given task type. Do you want to continue?',
    create_tasks_sequence_failed: 'A server error occurred while creating the tasks.',
    current: 'Tasks',
    current_status: 'Current status:',
    data_display: 'Data display',
    delete_all_text: 'Are you sure you want to delete all tasks for {name}? Please confirm by typing the task type name of the tasks you want to delete in the text field.',
    delete_all_error: 'Deleting all tasks for the given task type failed.',
    delete_error: 'An error occurred while deleting this task.',
    delete_comment: 'Are you sure you want to delete comments?',
    delete_comment_error: 'An error occurred while deleting comments.',
    delete_for_selection: 'Delete the selected task | Delete the {nbSelectedTasks} selected tasks',
    delete_for_selection_error: 'An error occurred while deleting the selected tasks.',
    delete_for_selection_hard_text: 'Are you sure you want to permanently remove the selected tasks? All related comments and previews will also be deleted. Please confirm by typing \'DELETE\' below.',
    delete_for_selection_hard_lock_text: 'DELETE',
    delete_preview: 'Are you sure you want to delete this preview?',
    delete_preview_error: 'An error occurred while deleting preview.',
    done: 'Done',
    download_pdf_file: 'Download .{extension} file',
    due_date: 'Due date status',
    due_after_today: 'Due after today',
    due_before_today: 'Due before today',
    due_next_week: 'Due next week',
    due_next_month: 'Due next month',
    due_previous_week: 'Due previous week',
    due_previous_month: 'Due previous month',
    due_this_month: 'Due this month',
    due_this_week: 'Due this week',
    estimation_over: 'Duration over estimation',
    estimation_approval_late: 'Due date is late (feedback)',
    estimation_done_late: 'Due date is late (done)',
    empty_cells_selected: '{count} empty cell selected | {count} empty cells selected',
    feedback: 'feedback',
    for_selection: 'For current list and filters',
    for_project: 'For production',
    full_task_type_names: 'Show full task type names',
    hide_infos: 'Hide additional information',
    hookup_playlist: 'Generate a hook-up playlist',
    late: 'Late status',
    my_checks: 'My checks',
    my_tasks: 'My tasks',
    nb_by_status: '{name} - {count} task | {name} - {count} tasks',
    new_revision_number: 'New revision number',
    next: 'Next task',
    no_comment: 'There are currently no comments for this task.',
    no_preview: 'There are no previews for this task.',
    no_task_selected: 'No task selected',
    number: 'task | tasks',
    open_page: 'Open the task page',
    pending: 'Pending',
    post: 'Post',
    post_comment_button: 'Post the comment',
    post_comment_on_tasks: 'Post the comment on the selected task | Post the comment on the {count} selected tasks',
    publish: 'Publish',
    publish_files: 'Publish the files',
    publish_revision: 'Publish revision',
    preview: 'Previews',
    previous: 'Previous task',
    revision_preview_file: 'If one of your selected files contains a revision number in its name (e.g. "preview-v3.png"), then it will be suggested as a new revision name (e.g. "revision 3") at the next step.',
    retake_filter_none: 'No retakes',
    retake_filter_with_retakes: 'With retakes',
    select_preview_file: 'Please select files (pictures, movies, etc.) from your hard drive to be used as a new preview revision for the current task:',
    select_status: 'Select a status',
    selected_entities: 'Selected entities',
    selected_tasks: 'Selected tasks',
    set_preview: 'Set current preview as thumbnail',
    set_preview_error: 'An error occurred while setting preview as thumbnail',
    set_thumbnails_from_tasks: 'Set the last preview of the selected task as thumbnail | Set the last previews of the {nbSelectedTasks} selected tasks as thumbnails',
    show_assignations: 'Show assignments',
    show_infos: 'Show additional information',
    show_section_stats: 'Show status bars per section',
    smaller: 'Reduce task panel',
    select_file: 'Please select the file from your hard drive you want to attach to your comment or message:',
    show_contact_sheet: 'Display as a contact sheet',
    subscribe_notifications: 'Subscribe to notifications',
    subscribe_to_tasks: 'Subscribe to notifications of the selected task | Subscribe to notifications of the {nbSelectedTasks} selected tasks',
    subscribed_to_notifications: 'Subscribed to notifications',
    unsubscribe_notifications: 'Unsubscribe from notifications',
    tasks: 'Tasks',
    use_current_frame: 'Use current frame',
    unassigned_tasks: 'Unassigned tasks',
    validated: 'Validated',
    validation: 'Validation',
    difficulty: {
      very_easy: 'Very easy',
      easy: 'Easy',
      medium: 'Medium',
      hard: 'Hard',
      very_hard: 'Very hard'
    },
    fields: {
      asset_type: 'Asset type',
      assignees: 'Assignees',
      before_after_tasks: 'Before/after tasks',
      count: 'Count',
      difficulty: 'Difficulty',
      done_date: 'Approval date',
      drawings: 'Drawings',
      due_date: 'Due date',
      duration: 'Duration',
      end_date: 'Feedback date',
      entity: 'Entity',
      entity_name: 'Name',
      estimated_quota: 'Quota',
      estimation: 'Estimation',
      frames: 'Fram.',
      last_comment: 'Last comment',
      last_comment_date: 'Last comment',
      nb_frames: 'Frames',
      no_task_type: 'No task type',
      parent: 'Parent',
      priority: 'Priority',
      production: 'Prod',
      real_end_date: 'Feedback date',
      real_start_date: 'WIP date',
      retake_count: 'Retakes',
      seconds: 'Seconds',
      sequence: 'Sequence',
      start_date: 'Start date',
      start_date_short: 'Start date',
      task_status: 'Status',
      task_status_short_name: 'Status',
      task_type: 'Type',
      tasks_after: 'Tasks after',
      tasks_before: 'Tasks before',
      timesheets: 'Timesheets'
    },
    colors: {
      title: 'Coloring',
      neutral: 'Neutral',
      status: 'Status color',
      late: 'Late in red'
    },
    priority: {
      emergency: 'Emergency',
      normal: 'Normal',
      high: 'High',
      very_high: 'Very high'
    },
    combobox_departments: {
      all_departments: 'All departments',
      my_departments: 'My departments'
    }
  },

  preview: {
    broken: 'This preview is broken.',
    processing: 'This preview is being processed...'
  },

  search: {
    limit: 'Max number of results:',
    match_details: 'match found in {target}',
    placeholder: 'Search for an entity in the database...',
    title: 'Entity search'
  },

  software_licenses: {
    create: 'Create a software license',
    create_error: 'An error occurred while saving the software license.',
    delete_error: 'An error occurred while deleting the software license.',
    delete_text: 'Are you sure you want to delete this software license?',
    edit_title: 'Edit software license',
    new_software_license: 'New software license',
    number: 'software license | software licenses',
    title: 'Software licenses',

    fields: {
      extension: 'Extension',
      name: 'Name',
      monthly_cost: 'Monthly cost',
      inventory_amount: 'Inventory amount',
      short_name: 'Short name',
      status: 'Status',
      version: 'Version'
    }
  },

  timesheets: {
    chart: 'Time chart',
    confirm_day_offs: 'Setting these days as days off will erase all time logged for the affected days. Are you sure you want to continue?',
    confirm_unset_day_offs: 'Days off are currently applied from {start} to {end}. Are you sure you want to remove this period?',
    day_off: 'Day off',
    day_off_no_logging: 'No time logging on a day off',
    day_total: '{day}: {hours} hour | {day}: {hours} hours',
    day_total_off: '{day}: day off',
    detail_level: 'Detail level',
    done_tasks: 'Done tasks',
    empty: 'No time logged for this period with the current filters.',
    expected: 'expected',
    export_timesheet: 'Export timesheet',
    export_timespents: 'Export time spent entries for open productions as a list',
    month: 'Month',
    in_salary: 'in salary',
    off: 'Off',
    salary: 'Salary',
    time_spents: 'Time spent (hours)',
    timelog_title: 'Timelog',
    title: 'Timesheets',
    unit: 'Unit',
    week_total: 'Week: {hours} hour | Week: {hours} hours',
    with_time_logged: 'With time logged',
    year: 'Year'
  },

  tours: {
    close: 'Close the tour',
    click: 'Click "{button}".',
    done: 'Finish',
    help: 'Help',
    progress: '{current} of {total}',
    restart: 'Take the tour again',
    resume: 'Resume the tour',
    start: 'Take the tour of this page',
    turn_off: 'Don\'t show tours again',
    turn_on: 'Show the tours again',
    all_tasks: {
      intro: {
        text: 'This page lists the tasks of every open production in one place. Filter them by production, status or task type to follow the work of the whole studio.',
        title: 'All tasks'
      }
    },
    asset: {
      intro: {
        text: 'Everything about one asset in one place: its tasks with their comments and previews, the shots it appears in, and its details.',
        title: 'The asset page'
      }
    },
    asset_library: {
      intro: {
        text: 'The library holds the assets shared between productions. Import them into a production instead of building them again.',
        title: 'The asset library'
      }
    },
    asset_types: {
      actions: {
        text: 'Hover over the row of a type to show its buttons: edit it, or delete it.',
        title: 'Edit and delete asset types'
      },
      form: {
        text: 'Name the type, then pick the task types its assets go through.',
        title: 'The asset type form'
      },
      intro: {
        text: 'Asset types sort the assets of every production: characters, props, sets, effects. Each type sets the task types of its assets, so a clear list keeps the asset pages tidy and saves setup work on each new production.',
        title: 'Asset types'
      },
      new: {
        text: 'Add a type for each family of assets your studio builds.',
        title: 'Add an asset type'
      }
    },
    assets: {
      actions: {
        text: 'Hover over the row of an asset to show its buttons: edit its name, type or description, or delete it.',
        title: 'Edit and delete assets'
      },
      form: {
        text: 'Pick a type and a name for your first asset.',
        title: 'The asset form'
      },
      intro: {
        text: 'Assets are the building blocks of the production: characters, props, sets, effects. This page lists them all with the status of each of their tasks, so the whole team sees what is done and what still needs work.',
        title: 'The asset list'
      },
      new: {
        text: 'Start with a single asset. Later, import a whole list from a CSV file with the import button.',
        title: 'Create an asset'
      },
      panel: {
        text: 'Comment on the task, change its status and upload previews here, without leaving the list.',
        title: 'The task panel'
      },
      status: {
        instruction: 'Click a status.',
        text: 'Each task type has a column, and each cell holds the task of the asset with its status. Open a task to work on it.',
        title: 'Open a task'
      }
    },
    back: {
      text: 'Resume this tour or take it again at any time from the help menu.',
      title: 'Back to the tour'
    },
    backgrounds: {
      actions: {
        text: 'Hover over the row of a background to show its buttons: edit it, or delete it.',
        title: 'Edit and delete backgrounds'
      },
      form: {
        text: 'Pick an HDRi file (.hdr) and name the background. The default one shows first in the player.',
        title: 'The background form'
      },
      intro: {
        text: 'HDRi backgrounds light and surround the 3D previews in the player. Each production picks the ones it offers.',
        title: '3D backgrounds'
      },
      new: {
        text: 'Upload a first HDRi background.',
        title: 'Add a background'
      }
    },
    bots: {
      actions: {
        text: 'Hover over the row of a bot to show its buttons: edit it, renew its token, or delete it.',
        title: 'Edit and delete bots'
      },
      form: {
        text: 'Name the bot and pick its role: it can do what a person with that role does.',
        title: 'The bot form'
      },
      intro: {
        text: 'Bots are accounts for scripts and pipeline tools: they reach the Kitsu API with a token instead of a password.',
        title: 'Bots'
      },
      new: {
        text: 'Create one for each tool that talks to Kitsu.',
        title: 'Add a bot'
      },
      token: {
        instruction: 'Copy the token, then close the window.',
        text: 'Generate the token of the bot and paste it into your tool: it is shown only once.',
        title: 'The bot token'
      }
    },
    breakdown: {
      assets: {
        text: 'Click an asset of this column to add it to the selected shots. On the shot, its - and + buttons change the number of occurrences.',
        title: 'Cast assets'
      },
      intro: {
        text: 'The breakdown lists the assets that appear in each shot: its casting. The team sees which assets each shot needs, and which are ready.',
        title: 'The breakdown'
      },
      shot: {
        instruction: 'Click a shot.',
        text: 'Select the shot to cast. Hold Ctrl or Shift to select several.',
        title: 'Select a shot'
      }
    },
    brief: {
      intro: {
        text: 'The brief describes the production for the whole team: its story, its style and its constraints.',
        title: 'The brief'
      }
    },
    budget: {
      actions: {
        text: 'Hover over the row of an entry to show its buttons: edit it, or delete it.',
        title: 'Edit and delete entries'
      },
      budget_actions: {
        text: 'Switch between the versions of the budget here. The pencil renames the selected one, and the bin deletes it.',
        title: 'Edit and delete the budget'
      },
      entry: {
        text: 'An entry is the salary of a person, or of a position still to fill, over a period.',
        title: 'Add an entry'
      },
      entry_form: {
        text: 'Pick the department and the person or position, then the start date, the duration and the daily salary.',
        title: 'The entry form'
      },
      form: {
        text: 'Name the budget and pick its currency.',
        title: 'The budget form'
      },
      intro: {
        text: 'Plan the costs of the production, department by department and month by month, then compare them with the real costs of the time logged.',
        title: 'The budget'
      },
      new: {
        text: 'Start with a first version. A new version keeps the previous ones to compare them.',
        title: 'Create a budget'
      }
    },
    concepts: {
      form: {
        text: 'Select or drop your images, then add them.',
        title: 'Pick the files'
      },
      intro: {
        text: 'Concepts hold the concept art of the production. Each one gets a review task, and links to the assets it designs.',
        title: 'Concepts'
      },
      new: {
        text: 'Each image becomes a concept.',
        title: 'Add concepts'
      },
      select: {
        instruction: 'Click a concept.',
        text: 'Open a concept to comment on it, change its status or link it to assets. The bar at the top of the page deletes the selected concepts.',
        title: 'Open a concept'
      }
    },
    custom_actions: {
      actions: {
        text: 'Hover over the row of a custom action to show its buttons: edit it, or delete it.',
        title: 'Edit and delete custom actions'
      },
      form: {
        text: 'Name the action, then enter the URL that receives the selection and the type of entity it applies to.',
        title: 'The custom action form'
      },
      intro: {
        text: 'A custom action sends the selected tasks to a URL of your pipeline, such as a script that builds a scene. It shows in the action bar of the lists.',
        title: 'Custom actions'
      },
      new: {
        text: 'Add one for each pipeline tool to run from Kitsu.',
        title: 'Add a custom action'
      }
    },
    departments: {
      actions: {
        text: 'Hover over the row of a department to show its buttons: edit it, or delete it.',
        title: 'Edit and delete departments'
      },
      form: {
        text: 'Name the department and pick its color.',
        title: 'The department form'
      },
      intro: {
        text: 'Departments group people by craft, such as Modeling or Animation. Supervisors manage the tasks of their departments, and every list filters by department.',
        title: 'Departments'
      },
      new: {
        text: 'Add one for each team of the studio.',
        title: 'Add a department'
      }
    },
    edit: {
      intro: {
        text: 'Everything about one edit in one place: its tasks with their comments and versions, and its details.',
        title: 'The edit page'
      }
    },
    edits: {
      actions: {
        text: 'Hover over the row of an edit to show its buttons: edit it, or delete it.',
        title: 'Edit and delete edits'
      },
      form: {
        text: 'Name the edit and describe it.',
        title: 'The edit form'
      },
      intro: {
        text: 'Edits are the cuts of the production, such as the animatic or the final edit. Each one has its own tasks and versions to review.',
        title: 'Edits'
      },
      new: {
        text: 'Start with the cut you review first.',
        title: 'Create an edit'
      }
    },
    entity_chats: {
      intro: {
        text: 'Each asset or shot has a chat for quick talks about it. This page gathers the chats you joined.',
        title: 'Entity chats'
      }
    },
    entity_search: {
      intro: {
        text: 'Search for an asset or a shot by name, then open its page.',
        title: 'Entity search'
      }
    },
    episode: {
      intro: {
        text: 'Everything about one episode in one place: its tasks with their comments and previews, and its details.',
        title: 'The episode page'
      }
    },
    episode_stats: {
      intro: {
        text: 'Follow the progress of each episode: how many of its tasks of each task type are in each status.',
        title: 'Episode statistics'
      }
    },
    episodes: {
      actions: {
        text: 'Hover over the row of an episode to show its buttons: edit it, or delete it.',
        title: 'Edit and delete episodes'
      },
      form: {
        text: 'Name the episode, such as E01, and describe it.',
        title: 'The episode form'
      },
      intro: {
        text: 'This page lists the episodes of the series with the status of each of their tasks.',
        title: 'Episodes'
      },
      new: {
        text: 'Add the episodes of the series one by one.',
        title: 'Create an episode'
      }
    },
    hardware_items: {
      actions: {
        text: 'Hover over the row of an item to show its buttons: edit it, or delete it.',
        title: 'Edit and delete hardware items'
      },
      form: {
        text: 'Name the item, then enter its stock and its monthly cost.',
        title: 'The hardware item form'
      },
      intro: {
        text: 'List the workstations and devices of the studio with their monthly cost. Departments link to the ones they need, and budgets count them.',
        title: 'Hardware items'
      },
      new: {
        text: 'Add one for each kind of device.',
        title: 'Add a hardware item'
      }
    },
    logs: {
      intro: {
        text: 'Review what happened in Kitsu: the changes made to the data, the logins and the uploaded previews.',
        title: 'Logs'
      }
    },
    main_schedule: {
      intro: {
        text: 'See the dates of every production on one timeline, to balance the work of the studio.',
        title: 'The studio schedule'
      }
    },
    my_checks: {
      intro: {
        text: 'This page lists the tasks of your departments that wait for your review. Open one to comment on it and change its status.',
        title: 'My checks'
      }
    },
    new_production: {
      intro: {
        text: 'This wizard sets up the production step by step: its name, type and dates, then its asset types, task types and statuses. A template fills them in at once.',
        title: 'Create a production'
      }
    },
    news_feed: {
      intro: {
        text: 'Follow the activity of the production as it happens: status changes, comments and new previews.',
        title: 'The news feed'
      }
    },
    notifications: {
      intro: {
        text: 'Kitsu tells you here when someone comments on your tasks, mentions you or assigns a task to you.',
        title: 'Notifications'
      }
    },
    open_productions: {
      intro: {
        text: 'This home page lists the open productions you take part in. Everything else in Kitsu happens inside a production: open one to reach its lists, its tasks and its reviews.',
        title: 'Your productions'
      }
    },
    people: {
      form: {
        text: 'Enter the name and email of the person, then add their departments, such as Modeling or Animation. Create the account and send the invitation in one click: they get an email to set their password.',
        title: 'Departments and invitation'
      },
      intro: {
        text: 'Everyone who works on your productions needs an account. The role sets what each person can do, and the departments group people by craft: supervisors manage the tasks of their departments, and every list filters by department.',
        title: 'The studio team'
      },
      new: {
        text: 'Add a team member with their email address.',
        title: 'Invite a team member'
      }
    },
    person: {
      intro: {
        text: 'See the tasks of a person, their schedule and the time they logged.',
        title: 'The page of a person'
      }
    },
    playlists: {
      actions: {
        text: 'The pencil renames the playlist, and the bin next to it deletes it.',
        title: 'Edit and delete the playlist'
      },
      add: {
        text: 'Click a shot to add it. The buttons above add the results of a search, or all the previews waiting for review, at once.',
        title: 'Fill the playlist'
      },
      form: {
        text: 'Name the playlist, then pick what it holds and the task type of its previews.',
        title: 'The playlist form'
      },
      intro: {
        text: 'Playlists gather previews to review them together, in dailies or with the client.',
        title: 'Playlists'
      },
      new: {
        text: 'Start a playlist for your next review session.',
        title: 'Create a playlist'
      }
    },
    production_asset_types: {
      intro: {
        text: 'Follow the progress of the assets type by type: how many of their tasks of each task type are in each status.',
        title: 'Asset type statistics'
      }
    },
    production_schedule: {
      intro: {
        text: 'Plan the production over time: the dates of each task type and the milestones.',
        title: 'The production schedule'
      }
    },
    production_settings: {
      intro: {
        text: 'Set the parameters of the production, such as its dates and frame rate, and pick the task types, statuses and asset types it uses.',
        title: 'Production settings'
      }
    },
    productions: {
      intro: {
        text: 'Each film, series or game of the studio is a production. This page lists them all, open and closed, to change their settings or close them once delivered.',
        title: 'The productions'
      },
      new: {
        text: 'A short wizard sets its name, type and dates, then its asset types, task types and statuses.',
        title: 'Create a production'
      }
    },
    profile: {
      avatar: {
        text: 'Your picture shows next to your comments and on the tasks assigned to you.',
        title: 'Add your picture'
      },
      avatar_form: {
        text: 'Pick a photo and frame it, then save it.',
        title: 'Your picture'
      },
      intro: {
        text: 'Your name, picture, language and notifications are set here. A picture helps the team recognize you, and a password of your own keeps the productions safe.',
        title: 'Your profile'
      },
      password: {
        text: 'Replace the password you were given with one of your own, at least 8 characters long.',
        title: 'Change your password'
      }
    },
    project_template_settings: {
      intro: {
        text: 'Set what this template gives a new production: its parameters, task types, statuses and asset types.',
        title: 'Template settings'
      }
    },
    project_templates: {
      actions: {
        text: 'Click the name of a template to open its settings, or the trash button of its card to delete it.',
        title: 'Open and delete templates'
      },
      form: {
        text: 'Name the template and pick its production type. Then click its name in the list to set its configuration.',
        title: 'The template form'
      },
      intro: {
        text: 'A template saves the setup of a production: task types, statuses, asset types and more. A new production starts from it in one step.',
        title: 'Production templates'
      },
      new: {
        text: 'Start with the setup you use the most.',
        title: 'Add a template'
      }
    },
    quota: {
      intro: {
        text: 'See the output of each artist per day, week or month, in shots or frames, to compare it with the expected pace.',
        title: 'Quotas'
      }
    },
    salary_scale: {
      intro: {
        text: 'Set the base salary of each position and seniority, department by department. Budgets use it to fill in the salary of their entries.',
        title: 'The salary scale'
      }
    },
    sequence: {
      intro: {
        text: 'Everything about one sequence in one place: its tasks with their comments and previews, and its details.',
        title: 'The sequence page'
      }
    },
    sequence_stats: {
      intro: {
        text: 'Follow the progress of each sequence: how many of its tasks of each task type are in each status.',
        title: 'Sequence statistics'
      }
    },
    sequences: {
      actions: {
        text: 'Hover over the row of a sequence to show its buttons: edit it, or delete it.',
        title: 'Edit and delete sequences'
      },
      form: {
        text: 'Name the sequence, such as SQ01, and describe it.',
        title: 'The sequence form'
      },
      intro: {
        text: 'This page lists the sequences of the production with the status of their own tasks, for the work done on a whole sequence.',
        title: 'Sequences'
      },
      new: {
        text: 'Sequences group the shots of the production.',
        title: 'Create a sequence'
      }
    },
    settings: {
      intro: {
        text: 'Set what applies to the whole studio: its name and logo, its working days and hours, and its integrations with chat tools.',
        title: 'Studio settings'
      }
    },
    shot: {
      intro: {
        text: 'Everything about one shot in one place: its tasks with their comments and previews, the assets cast in it, and its details.',
        title: 'The shot page'
      }
    },
    shots: {
      actions: {
        text: 'Hover over the row of a shot to show its buttons: edit its name, sequence or frame range, or delete it.',
        title: 'Edit and delete shots'
      },
      form: {
        instruction: 'Click "{button}" once your shots are created.',
        text: 'Add a sequence and select it, then add its shots one by one or as a numbered range. When the production has episodes, start with the episode.',
        title: 'Sequences and shots'
      },
      intro: {
        text: 'This page lists every shot of the production, grouped by sequence, with the status of each of its tasks. The whole team follows the progress of the production here, shot by shot.',
        title: 'The shot list'
      },
      new: {
        text: 'Sequences and their shots are created in the same window.',
        title: 'Create sequences and shots'
      }
    },
    software_licenses: {
      actions: {
        text: 'Hover over the row of a license to show its buttons: edit it, or delete it.',
        title: 'Edit and delete software licenses'
      },
      form: {
        text: 'Name the software, then enter its version, its stock of licenses and its monthly cost.',
        title: 'The software license form'
      },
      intro: {
        text: 'List the software licenses of the studio with their monthly cost. Departments link to the ones they use, and budgets count them.',
        title: 'Software licenses'
      },
      new: {
        text: 'Add one for each software the studio pays for.',
        title: 'Add a software license'
      }
    },
    status_automations: {
      actions: {
        text: 'Hover over the row of an automation to show its buttons: edit it, or delete it.',
        title: 'Edit and delete automations'
      },
      form: {
        text: 'Pick the task type and the status that trigger it, then the task type and the status it sets.',
        title: 'The automation form'
      },
      intro: {
        text: 'An automation changes a status for you: when a task reaches a status, it changes the status of another task of the same asset or shot.',
        title: 'Status automations'
      },
      new: {
        text: 'Add one for each hand-off between two task types.',
        title: 'Add an automation'
      }
    },
    studios: {
      actions: {
        text: 'Hover over the row of a studio to show its buttons: edit it, or delete it.',
        title: 'Edit and delete studios'
      },
      form: {
        text: 'Name the studio and pick its color.',
        title: 'The studio form'
      },
      intro: {
        text: 'When several studios or vendors work on your productions, assign each person to their studio to tell the teams apart.',
        title: 'Studios'
      },
      new: {
        text: 'Add one for each studio or vendor.',
        title: 'Add a studio'
      }
    },
    task: {
      intro: {
        text: 'Everything about one task: its comments, its previews and the history of its statuses.',
        title: 'The task page'
      }
    },
    task_status: {
      actions: {
        text: 'Hover over the row of a status to show its buttons: edit it, or delete it. The default status cannot be deleted.',
        title: 'Edit and delete statuses'
      },
      form: {
        text: 'Pick a name, a short name and a color. The options set what the status means, such as asking for a review or marking the task as done.',
        title: 'The status form'
      },
      intro: {
        text: 'A status tells where each task stands: to do, in progress, waiting for approval, retake, done. Each production picks its statuses from this list, and they drive the to-do lists, the reviews and the statistics.',
        title: 'Task statuses'
      },
      new: {
        text: 'Add a status for each stage of your review process.',
        title: 'Add a status'
      }
    },
    task_type: {
      intro: {
        text: 'Follow every task of this task type in the production: assign them, estimate them and plan them over time.',
        title: 'A task type of the production'
      }
    },
    task_types: {
      actions: {
        text: 'Hover over the row of a task type to show its buttons: edit it, or delete it once no task uses it.',
        title: 'Edit and delete task types'
      },
      form: {
        text: 'Name the task type, then pick its color and the department in charge.',
        title: 'The task type form'
      },
      intro: {
        text: 'Task types are the steps of the pipeline, such as modeling, layout or animation. Each one adds a column of tasks to the asset or shot lists of the productions that use it.',
        title: 'Task types'
      },
      new: {
        text: 'A task type added from this tab is a shot task type.',
        title: 'Add a task type'
      },
      shots: {
        instruction: 'Click the "{tab}" tab.',
        text: 'Assets, shots, sequences, episodes and edits each have their own task types.',
        title: 'Task types of shots'
      }
    },
    team: {
      actions: {
        text: 'The button at the end of a row takes the person out of the team.',
        title: 'Remove a member'
      },
      add: {
        instruction: 'Pick a person, then click "{button}".',
        text: 'The side panel adds a whole department or the team of another production at once.',
        title: 'Add a team member'
      },
      intro: {
        text: 'The team of a production is the people who work on it: artists only see the productions whose team they are in.',
        title: 'The production team'
      }
    },
    team_schedule: {
      intro: {
        text: 'See who works on what and when, person by person, to balance the workload of the team.',
        title: 'The team schedule'
      }
    },
    timesheets: {
      intro: {
        text: 'See the time each person logged, by day, week, month or year.',
        title: 'Timesheets'
      }
    },
    todos: {
      intro: {
        text: 'This page lists the tasks assigned to you. Open one to comment on it, upload a preview or change its status, and log your time in the timesheet tab.',
        title: 'My tasks'
      }
    }
  },

  days_off: {
    title: 'Days off',
    period: 'Period',
    description: 'Description',
    updated_at: 'Update date',
    nb_days_off: 'Day off | Days off',
    no_day_off: 'No day off for the selected period.',
    no_days_off: 'You have registered no day off yet.',
    add: 'Add day off',
    edit: 'Edit day off',
    delete: 'Delete day off',
    confirm_day_offs: 'Setting these days off will erase all time logged for the affected days. Are you sure you want to continue?',
    confirm_unset_day_offs: 'Days off are currently applied from {start} to {end}. Are you sure you want to remove this period?',
    error_days_off: 'An error occurred while updating days off.',
    upcoming: 'Upcoming',
    past: 'Past',
    nb_days: '{count} day | {count} days',
    off_day: 'Day off: {description}',
    default_description: 'Day off'
  },

  library: {
    asset_library: 'Asset library',
    from_library: 'From the asset library',
    import_from_asset_type: 'Import all assets from selected type and production',
    import_from_list: 'Import selected assets from the list',
    import_from_production: 'Import all assets from selected production',
    manage: 'Add assets to your library',
    no_entities: 'No entities are available',
    no_open_productions: 'No open productions',
    no_shared_assets: 'No shared assets are available',
    remove_selected_assets: 'Remove the selected asset from the library | Remove {nbSelectedAssets} selected assets from the library',
    select_asset_type: 'Select an asset type',
    select_production: 'Select a production',
    fields: {
      name: 'Name',
      production: 'Production',
      created_at: 'Creation date',
      updated_at: 'Update date'
    }
  },

  wrong_browser: {
    title: 'Your browser is not supported by Kitsu',
    outdated:
      'Your browser ({browser}) is too old: please update it to its latest version, or install a modern, up-to-date browser (Chrome, Firefox, Safari, Edge or Opera).'
  },

  row_actions: {
    archive: 'Archive',
    change_avatar: 'Change avatar',
    change_password: 'Change password',
    delete: 'Delete',
    edit: 'Edit',
    history: 'History',
    refresh: 'Refresh',
    restore: 'Restore'
  }
}
