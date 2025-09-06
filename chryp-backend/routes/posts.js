const express = require('express');
const Post = require('../models/Post');
const auth = require('../middleware/auth');
const router = express.Router();

// Get all posts with filters
router.get('/', auth, async (req, res) => {
  try {
    const { filter, category, page = 1, limit = 10 } = req.query;
    let query = {};

    // Apply category filter
    if (category && category !== 'all') {
      query.category = category;
    }

    let postsQuery = Post.find(query)
      .populate('author', 'name username avatar')
      .sort({ createdAt: -1 });

    // Apply pagination
    const pageNum = parseInt(page);
    const limitNum = parseInt(limit);
    const skip = (pageNum - 1) * limitNum;
    
    postsQuery = postsQuery.skip(skip).limit(limitNum);

    const posts = await postsQuery;
    const total = await Post.countDocuments(query);

    // Apply additional filters (liked, saved) in memory
    let filteredPosts = posts;
    
    if (filter === 'liked') {
      filteredPosts = posts.filter(post => 
        post.likes.includes(req.user._id)
      );
    } else if (filter === 'saved') {
      filteredPosts = posts.filter(post => 
        post.savedBy.includes(req.user._id)
      );
    }

    res.json({
      posts: filteredPosts,
      currentPage: pageNum,
      totalPages: Math.ceil(total / limitNum),
      totalPosts: total
    });
  } catch (error) {
    console.error('Get posts error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Create a new post
router.post('/', auth, async (req, res) => {
  try {
    const { title, content, type, category, media } = req.body;

    const post = new Post({
      title,
      content,
      type,
      category,
      author: req.user._id,
      media
    });

    await post.save();
    await post.populate('author', 'name username avatar');

    res.status(201).json({
      message: 'Post created successfully',
      post
    });
  } catch (error) {
    console.error('Create post error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Like/Unlike a post
router.post('/:postId/like', auth, async (req, res) => {
  try {
    const post = await Post.findById(req.params.postId);
    
    if (!post) {
      return res.status(404).json({ message: 'Post not found' });
    }

    const isLiked = post.likes.includes(req.user._id);

    if (isLiked) {
      // Unlike
      post.likes = post.likes.filter(
        userId => userId.toString() !== req.user._id.toString()
      );
    } else {
      // Like
      post.likes.push(req.user._id);
    }

    await post.save();
    
    res.json({
      message: isLiked ? 'Post unliked' : 'Post liked',
      likes: post.likes.length
    });
  } catch (error) {
    console.error('Like post error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Save/Unsave a post
router.post('/:postId/save', auth, async (req, res) => {
  try {
    const post = await Post.findById(req.params.postId);
    
    if (!post) {
      return res.status(404).json({ message: 'Post not found' });
    }

    const isSaved = post.savedBy.includes(req.user._id);

    if (isSaved) {
      // Unsave
      post.savedBy = post.savedBy.filter(
        userId => userId.toString() !== req.user._id.toString()
      );
    } else {
      // Save
      post.savedBy.push(req.user._id);
    }

    await post.save();
    
    res.json({
      message: isSaved ? 'Post unsaved' : 'Post saved'
    });
  } catch (error) {
    console.error('Save post error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Add comment to a post
router.post('/:postId/comment', auth, async (req, res) => {
  try {
    const { text } = req.body;
    const post = await Post.findById(req.params.postId);
    
    if (!post) {
      return res.status(404).json({ message: 'Post not found' });
    }

    post.comments.push({
      user: req.user._id,
      text
    });

    await post.save();
    await post.populate('comments.user', 'name username avatar');

    const newComment = post.comments[post.comments.length - 1];
    
    res.status(201).json({
      message: 'Comment added successfully',
      comment: newComment
    });
  } catch (error) {
    console.error('Add comment error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Delete a post
router.delete('/:postId', auth, async (req, res) => {
  try {
    const post = await Post.findById(req.params.postId);
    
    if (!post) {
      return res.status(404).json({ message: 'Post not found' });
    }

    // Check if user owns the post
    if (post.author.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Not authorized to delete this post' });
    }

    await Post.findByIdAndDelete(req.params.postId);
    
    res.json({ message: 'Post deleted successfully' });
  } catch (error) {
    console.error('Delete post error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;