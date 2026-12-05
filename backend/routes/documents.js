const express = require('express');
const router = express.Router();
const { isAuthenticated, isTeacher } = require('../middleware/auth');
const { documentUpload } = require('../middleware/upload');
const { getPacks, createPack, updatePack, deletePack, addPackFiles, updatePackFile, downloadPack } = require('../controllers/packController');
const { getDocuments, uploadDocument, updateDocument, deleteDocument, downloadDocument, viewDocument, getOtherClasses } = require('../controllers/documentController');

// Assessment packs (declared before the /:id routes)
router.get('/packs', isAuthenticated, getPacks);
router.post('/packs', isAuthenticated, isTeacher, createPack);
router.get('/packs/:id/download', isAuthenticated, downloadPack);
router.put('/packs/:id', isAuthenticated, isTeacher, updatePack);
router.delete('/packs/:id', isAuthenticated, isTeacher, deletePack);
router.post('/packs/:id/files', isAuthenticated, isTeacher, addPackFiles);
router.put('/packs/:id/files/:docId', isAuthenticated, isTeacher, updatePackFile);

router.get('/', isAuthenticated, getDocuments);
router.get('/other-classes', isAuthenticated, getOtherClasses);
router.post('/', isAuthenticated, isTeacher, documentUpload.single('file'), uploadDocument);
router.put('/:id', isAuthenticated, isTeacher, updateDocument);
router.delete('/:id', isAuthenticated, isTeacher, deleteDocument);
router.get('/:id/download', isAuthenticated, downloadDocument);
router.get('/:id/view', isAuthenticated, viewDocument);

module.exports = router;
