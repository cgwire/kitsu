import ImportModal from '@/components/modals/ImportModal.vue'

// Keeps the props of the import modal and the reset a page calls on the way
// back from the preview.
export const importModalStub = {
  name: 'ImportModal',
  props: ImportModal.props,
  template: '<div />',
  methods: { reset: () => {} }
}
